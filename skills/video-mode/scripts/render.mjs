import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  inputsHash, loadChannel, loadPlaywright, loadProject, loudness, LUFS_TOLERANCE, outputSettings, parseArgs, run, TARGET_LUFS, timeline,
} from "./project.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf",
};
const ORIGIN = "http://video.local";
const SAMPLE_RATE = 48000;
const PAGE_TIMEOUT = 30000;

/** Chromium の部分的な再描画では縁の濃淡がわずかに変わる。狭い範囲の小さな差は同じとみなす。 */
const MAX_DIFFERENCE = 32;
const SMALL_DIFFERENCE = 2;
const MAX_CHANGED_RATIO = 0.01;

function prepareWindow({ scene, screen }) {
  window.scene = scene;
  let state = 1;
  Math.random = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  window.Date = new Proxy(Date, {
    construct: (RealDate, values, target) => Reflect.construct(RealDate, values.length ? values : [0], target),
    apply: (RealDate) => new RealDate(0).toString(),
    get: (RealDate, key) => (key === "now" ? () => 0 : RealDate[key]),
  });
  performance.now = () => 0;
  if (screen === "2d") {
    for (const type of [HTMLCanvasElement, OffscreenCanvas]) {
      const getContext = type.prototype.getContext;
      type.prototype.getContext = function (kind, ...rest) {
        if (/webgl|webgpu/.test(kind)) throw new Error("2d の動画では WebGL を使えない");
        return getContext.call(this, kind, ...rest);
      };
    }
  }
}

async function prepareScene() {
  await window.ready;
  const style = document.createElement("style");
  style.textContent = "*, *::before, *::after { will-change: auto !important; }";
  document.head.append(style);
  const animations = document.getAnimations();
  animations.forEach((animation) => animation.pause());
  if (typeof window.seek !== "function" && !animations.length) throw new Error("window.seek も CSS アニメーションもない");
  window.__seek = async (t) => {
    animations.forEach((animation) => { animation.currentTime = t * 1000; });
    await window.seek?.(t);
    if (document.getAnimations().some((animation) => !animations.includes(animation))) {
      throw new Error("読み込み後に CSS transition か別のアニメーションが始まった。window.seek で t から計算する");
    }
    await document.fonts.ready;
  };
}

function visibleText() {
  let text = "";
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.closest("rt, rp")) continue;
    if (!node.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (box.width && box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1) text += node.textContent;
  }
  return text;
}

function localFile(root, pathname) {
  try {
    const file = realpathSync(path.join(root, decodeURIComponent(pathname)));
    if (file === path.join(root, "delivery.json") || file.startsWith(path.join(root, "voice") + path.sep)) return null;
    return file.startsWith(root + path.sep) && statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

async function openScene(browser, project, scene, settings) {
  const { root, board } = project;
  const page = await browser.newPage({
    viewport: { width: board.width, height: board.height }, deviceScaleFactor: settings.scale,
  });
  const problems = new Set();
  let abort;
  const aborted = new Promise((_, reject) => { abort = reject; });
  aborted.catch(() => {});
  const report = (problem) => {
    problems.add(problem);
    abort(new Error(problem));
  };
  const guard = async (work) => {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${PAGE_TIMEOUT / 1000} 秒待っても画面の準備が終わらない`)), PAGE_TIMEOUT);
    });
    try {
      return await Promise.race([work, aborted, timeout]);
    } catch (error) {
      throw new Error(problems.size ? [...problems].join("\n") : error.message);
    } finally {
      clearTimeout(timer);
    }
  };
  page.on("pageerror", (error) => report(error.message));
  page.on("console", (message) => { if (message.type() === "error") report(message.text()); });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) {
      report(`外部への通信: ${url.href}`);
      return route.abort();
    }
    if (url.pathname === "/favicon.ico") return route.fulfill({ status: 204 });
    const file = localFile(root, url.pathname);
    if (!file) {
      report(`ファイルがない: ${url.pathname}`);
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({ body: readFileSync(file), contentType: TYPES[path.extname(file)] ?? "application/octet-stream" });
  });
  await page.addInitScript(prepareWindow, {
    scene: { id: scene.id, duration: scene.duration, width: board.width, height: board.height, fps: settings.fps },
    screen: board.screen,
  });
  return {
    page,
    async load() {
      await guard(page.goto(`${ORIGIN}/scenes/${scene.id}.html`, { waitUntil: "load" }));
      await guard(page.evaluate(prepareScene));
    },
    async frame(t, options = { type: "jpeg", quality: 95 }) {
      await guard(page.evaluate((time) => window.__seek(time), t));
      return guard(page.screenshot(options));
    },
    visibleText: () => guard(page.evaluate(visibleText)),
  };
}

function looksSame(first, second, work) {
  if (first.equals(second)) return true;
  const [a, b] = [first, second].map((image, index) => {
    const source = path.join(work, `compare-${index}.jpg`);
    const pixels = path.join(work, `compare-${index}.rgb`);
    writeFileSync(source, image);
    run("ffmpeg", ["-y", "-i", source, "-f", "rawvideo", "-pix_fmt", "rgb24", pixels]);
    return readFileSync(pixels);
  });
  let changed = 0;
  for (let i = 0; i < a.length; i++) {
    const difference = Math.abs(a[i] - b[i]);
    if (difference > MAX_DIFFERENCE) return false;
    if (difference > SMALL_DIFFERENCE) changed++;
  }
  return changed <= a.length * MAX_CHANGED_RATIO;
}

const comparable = (text) => text.replace(/\s/g, "").toLowerCase();
const frameAt = (scene, percent) => Math.floor((scene.frames - 1) * percent / 100);

async function captureScene(view, scene, settings, work) {
  const output = path.join(work, "scene.mp4");
  await view.load();
  const encoder = spawn("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(settings.fps), "-i", "-",
    "-vf", "scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p",
    "-c:v", "libx264", "-preset", settings.draft ? "veryfast" : "medium", "-crf", settings.draft ? "26" : "17",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", output,
  ], { stdio: ["pipe", "ignore", "pipe"] });
  let encoderLog = "";
  encoder.stderr.on("data", (chunk) => { encoderLog += chunk; });
  encoder.stdin.on("error", () => {});
  const closed = once(encoder, "close");
  try {
    const samples = new Map([90, 10, 70, 30, 50].map((percent) => [frameAt(scene, percent), null]));
    let unseen = scene.text;
    for (let i = 0; i < scene.frames; i++) {
      const image = await view.frame(i / settings.fps);
      if (samples.has(i)) samples.set(i, image);
      if (unseen.length) {
        const shown = comparable(await view.visibleText());
        unseen = unseen.filter((text) => !shown.includes(comparable(text)));
      }
      if (encoder.exitCode !== null) break;
      if (!encoder.stdin.write(image)) await Promise.race([once(encoder.stdin, "drain"), closed]);
    }
    encoder.stdin.end();
    const [code] = await closed;
    if (code !== 0) throw new Error(`ffmpeg が失敗\n${encoderLog}`);
    if (unseen.length) throw new Error(`画面内に全体が表示されない文言: ${unseen.join(" / ")}`);
    for (const [index, image] of samples) {
      if (!looksSame(image, await view.frame(index / settings.fps), work)) {
        throw new Error(`${(index / settings.fps).toFixed(2)} 秒に戻すと画面が変わる。前のフレームへの依存をなくす`);
      }
    }
    return output;
  } finally {
    encoder.kill("SIGKILL");
  }
}

async function renderScene(browser, project, scene, settings) {
  const work = path.join(settings.work, "scenes", scene.id);
  const stills = path.join(project.root, "out/scenes");
  const stillPath = (percent) => path.join(stills, `${scene.id}-${String(percent).padStart(2, "0")}.png`);
  const percents = settings.stills ? [5, 25, 50, 75, 95] : [];
  mkdirSync(work, { recursive: true });
  mkdirSync(stills, { recursive: true });
  percents.forEach((percent) => rmSync(stillPath(percent), { force: true }));
  const view = await openScene(browser, project, scene, settings);
  try {
    const output = await captureScene(view, scene, settings, work);
    for (const percent of percents) {
      writeFileSync(stillPath(percent), await view.frame(frameAt(scene, percent) / settings.fps, { type: "png" }));
    }
    return output;
  } catch (error) {
    throw new Error(`${scene.id}: ${error.message}`);
  } finally {
    await view.page.close();
  }
}

async function renderAudio(project, schedule, work) {
  const module = await import(pathToFileURL(path.join(project.root, "audio.mjs")));
  const length = Math.round(SAMPLE_RATE * schedule.duration);
  const channels = await module.default({ sampleRate: SAMPLE_RATE, length, duration: schedule.duration, scenes: schedule.scenes });
  if (channels?.length !== 2 || channels.some((channel) => channel.length < length)) throw new Error("audio.mjs: 左右 2 本の、length 個以上の配列を返す");
  const data = new Float32Array(length * 2);
  let peak = 0;
  for (let i = 0; i < length; i++) {
    for (let side = 0; side < 2; side++) {
      const value = channels[side][i];
      if (!Number.isFinite(value)) throw new Error(`audio.mjs: ${i} 番目が数値ではない`);
      data[i * 2 + side] = value;
      peak = Math.max(peak, Math.abs(value));
    }
  }
  if (peak < 1e-4) throw new Error("audio.mjs: 無音になっている");
  const raw = path.join(work, "audio.f32");
  const source = path.join(work, "source.wav");
  const output = path.join(work, "audio.wav");
  writeFileSync(raw, Buffer.from(data.buffer));
  run("ffmpeg", ["-y", "-f", "f32le", "-ar", String(SAMPLE_RATE), "-ac", "2", "-i", raw, "-c:a", "pcm_f32le", source]);
  const { integrated } = loudness(source);
  if (!Number.isFinite(integrated)) throw new Error("audio.mjs: 音量を計測できない");
  run("ffmpeg", ["-y", "-i", source, "-af", `volume=${TARGET_LUFS - integrated}dB,alimiter=limit=0.8:level=false`, "-ar", String(SAMPLE_RATE), output]);
  const result = loudness(output).integrated;
  if (!(Math.abs(result - TARGET_LUFS) <= LUFS_TOLERANCE)) {
    throw new Error(`audio.mjs: 音量を ${TARGET_LUFS} LUFS に揃えられない（${result} LUFS）。打音の頂点を抑えるか、持続する音を足す`);
  }
  return output;
}

async function renderVideo(project, schedule, scenes, settings) {
  const browser = await loadPlaywright(project.root).chromium.launch({
    args: project.board.screen === "3d" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [],
  });
  try {
    const videos = new Array(scenes.length);
    let next = 0;
    const worker = async () => {
      while (next < scenes.length) {
        const index = next++;
        videos[index] = await renderScene(browser, project, scenes[index], settings);
      }
    };
    const results = await Promise.allSettled(Array.from({ length: Math.min(4, scenes.length) }, worker));
    const failures = results.filter((result) => result.status === "rejected").map((result) => result.reason.message);
    if (failures.length) throw new Error(failures.join("\n"));
    return videos;
  } finally {
    await browser.close();
  }
}

async function main() {
  const { project: directory, options } = parseArgs(process.argv.slice(2), {
    draft: "flag", validate: "flag", audio: "flag", scene: "value",
  });
  if (options.validate && !existsSync(path.join(directory, "storyboard.json"))) {
    const channel = loadChannel(directory);
    if (!channel) throw new Error(`storyboard.json も channel.json もない: ${directory}`);
    console.log(`OK チャンネル ${channel.id}（${channel.revision}）`);
    return;
  }
  const project = loadProject(directory);
  const { root, board } = project;
  if (options.validate) {
    console.log(`OK ${board.scenes.length} シーン、${timeline(board, board.fps).duration.toFixed(2)} 秒`);
    return;
  }
  const settings = { ...outputSettings(board, options.draft), draft: options.draft, stills: Boolean(options.scene) };
  const schedule = timeline(board, settings.fps);
  const scenes = options.scene ? schedule.scenes.filter((scene) => scene.id === options.scene) : schedule.scenes;
  if (!scenes.length) throw new Error(`シーンがない: ${options.scene}`);
  if (options.audio && board.audio === null) throw new Error("storyboard.json の audio が null");
  const hasAudio = !options.scene && board.audio !== null;
  if (hasAudio && !existsSync(path.join(root, "audio.mjs"))) throw new Error("storyboard.json に音の方針があるが audio.mjs がない");
  if (!options.audio && board.screen === "3d" && !existsSync(path.join(root, "vendor/three/build/three.module.js"))) {
    throw new Error("3D の部品がない。add-three.mjs を先に実行する");
  }

  const out = path.join(root, "out");
  mkdirSync(path.join(out, "scenes"), { recursive: true });
  writeFileSync(path.join(out, ".gitignore"), "*\n");
  const output = path.join(out, options.audio ? "audio.wav" : options.scene ? `scenes/${options.scene}.mp4` : settings.name);
  const stamp = `${output}.inputs`;
  rmSync(`${output}.checked`, { force: true });
  rmSync(stamp, { force: true });
  rmSync(output, { force: true });
  const inputs = inputsHash(root);
  settings.work = mkdtempSync(path.join(tmpdir(), "video-mode-"));
  try {
    const audio = hasAudio ? await renderAudio(project, schedule, settings.work) : null;
    if (options.audio) {
      copyFileSync(audio, output);
      console.log(output);
      return;
    }
    const videos = await renderVideo(project, schedule, scenes, settings);
    const list = path.join(settings.work, "list.txt");
    writeFileSync(list, videos.map((file) => `file '${path.relative(settings.work, file)}'\n`).join(""));
    const merged = path.join(settings.work, "merged.mp4");
    run("ffmpeg", [
      "-y", "-f", "concat", "-safe", "0", "-i", list, ...(audio ? ["-i", audio, "-c:a", "aac", "-b:a", "192k"] : []),
      "-c:v", "copy", "-movflags", "+faststart", merged,
    ]);
    copyFileSync(merged, output);
    if (!options.scene) writeFileSync(stamp, inputs);
    console.log(output);
  } finally {
    rmSync(settings.work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
