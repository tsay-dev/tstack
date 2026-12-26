import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadPlaywright, loadProject, loudness, parseArgs, run, timeline } from "./project.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf",
};
const ORIGIN = "http://video.local";
const SAMPLE_RATE = 48000;
const TARGET_LUFS = -14;
const VISIBLE_DIFFERENCE = 32;

async function openScene(browser, root, board, scene, fps, scale) {
  const page = await browser.newPage({
    viewport: { width: board.width, height: board.height }, deviceScaleFactor: scale,
  });
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) {
      problems.push(`外部への通信: ${url.href}`);
      return route.abort();
    }
    if (url.pathname === "/favicon.ico") return route.fulfill({ status: 204 });
    const file = path.join(root, decodeURIComponent(url.pathname));
    if (!existsSync(file) || !realpathSync(file).startsWith(root + path.sep)) {
      problems.push(`ファイルがない: ${url.pathname}`);
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({ body: readFileSync(file), contentType: TYPES[path.extname(file)] ?? "application/octet-stream" });
  });
  await page.addInitScript((value) => { window.scene = value; }, {
    id: scene.id, duration: scene.duration, width: board.width, height: board.height, fps,
  });
  await page.goto(`${ORIGIN}/scenes/${scene.id}.html`, { waitUntil: "load" });
  const controllable = await page.evaluate(async () => {
    await window.ready;
    const animations = document.getAnimations();
    animations.forEach((animation) => animation.pause());
    window.__seek = async (t) => {
      animations.forEach((animation) => { animation.currentTime = t * 1000; });
      await window.seek?.(t);
      await document.fonts.ready;
    };
    return typeof window.seek === "function" || animations.length > 0;
  });
  if (!controllable) problems.push("window.seek も CSS アニメーションもない");
  const assertClean = () => {
    if (problems.length) throw new Error(`${scene.id}: ${[...new Set(problems)].join("\n")}`);
  };
  assertClean();
  return {
    page,
    assertClean,
    async frame(t, options = { type: "jpeg", quality: 95 }) {
      await page.evaluate((time) => window.__seek(time), t);
      return page.screenshot(options);
    },
  };
}

/** 部分的な再描画では縁の濃淡がわずかに変わるため、見て分かる差だけを違いとする。 */
function looksSame(first, second, work, id) {
  if (first.equals(second)) return true;
  const [a, b] = [first, second].map((image, index) => {
    const source = path.join(work, `${id}-${index}.jpg`);
    const pixels = path.join(work, `${id}-${index}.rgb`);
    writeFileSync(source, image);
    run("ffmpeg", ["-y", "-i", source, "-f", "rawvideo", "-pix_fmt", "rgb24", pixels]);
    return readFileSync(pixels);
  });
  return a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) <= VISIBLE_DIFFERENCE);
}

function clippedText(page) {
  return page.evaluate(() => {
    const found = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.textContent.trim();
      const parent = node.parentElement;
      if (!text || !parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (!box.width) continue;
      if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) found.push(text.slice(0, 40));
    }
    return found;
  });
}

async function renderScene(browser, project, scene, settings) {
  const { root, board } = project;
  const view = await openScene(browser, root, board, scene, settings.fps, settings.scale);
  const output = path.join(settings.work, `${scene.id}.mp4`);
  const encoder = spawn("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(settings.fps), "-i", "-",
    "-vf", "scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p",
    "-c:v", "libx264", "-preset", settings.draft ? "veryfast" : "medium", "-crf", settings.draft ? "26" : "17",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", output,
  ], { stdio: ["pipe", "ignore", "pipe"] });
  let encoderLog = "";
  encoder.stderr.on("data", (chunk) => { encoderLog += chunk; });
  encoder.stdin.on("error", () => {});
  const closed = once(encoder, "close");
  try {
    const middle = Math.floor(scene.frames / 2);
    let expected;
    for (let i = 0; i < scene.frames; i++) {
      const image = await view.frame(i / settings.fps);
      if (i === middle) {
        expected = image;
        for (const text of await clippedText(view.page)) console.warn(`警告 ${scene.id}: 中間時点で文字が画面外: ${text}`);
      }
      if (encoder.exitCode !== null) break;
      if (!encoder.stdin.write(image)) await Promise.race([once(encoder.stdin, "drain"), closed]);
    }
    encoder.stdin.end();
    const [code] = await closed;
    if (code !== 0) throw new Error(`${scene.id}: ffmpeg が失敗\n${encoderLog}`);
    if (!looksSame(expected, await view.frame(middle / settings.fps), settings.work, scene.id)) {
      throw new Error(`${scene.id}: 同じ時刻に戻すと画面が変わる。前のフレーム、乱数、現在時刻への依存をなくす`);
    }
    if (settings.stills) {
      const directory = path.join(root, "out/scenes");
      mkdirSync(directory, { recursive: true });
      for (const percent of [5, 25, 50, 75, 95]) {
        const t = Math.floor((scene.frames - 1) * percent / 100) / settings.fps;
        writeFileSync(path.join(directory, `${scene.id}-${String(percent).padStart(2, "0")}.png`), await view.frame(t, { type: "png" }));
      }
    }
    view.assertClean();
    return output;
  } finally {
    encoder.kill();
    await view.page.close();
  }
}

async function renderAudio(project, schedule, work) {
  const module = await import(pathToFileURL(path.join(project.root, "audio.mjs")));
  const channels = await module.default({ sampleRate: SAMPLE_RATE, duration: schedule.duration, scenes: schedule.scenes });
  const length = Math.round(SAMPLE_RATE * schedule.duration);
  if (channels?.length !== 2 || channels.some((channel) => channel.length < length)) throw new Error("audio.mjs: 左右 2 本の、尺に足りる配列を返す");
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
  return output;
}

async function main() {
  const { project: directory, options } = parseArgs(process.argv.slice(2), { draft: "flag", validate: "flag", scene: "value" });
  const project = loadProject(directory);
  const { root, board } = project;
  if (options.validate) {
    console.log(`OK ${board.scenes.length} シーン、${timeline(board, board.fps).duration.toFixed(2)} 秒`);
    return;
  }
  const fps = options.draft ? Math.min(15, board.fps) : board.fps;
  const schedule = timeline(board, fps);
  const scenes = options.scene ? schedule.scenes.filter((scene) => scene.id === options.scene) : schedule.scenes;
  if (!scenes.length) throw new Error(`シーンがない: ${options.scene}`);
  const hasAudio = !options.scene && board.audio !== null;
  if (hasAudio && !existsSync(path.join(root, "audio.mjs"))) throw new Error("storyboard.json に音の方針があるが audio.mjs がない");

  if (board.screen === "3d" && !existsSync(path.join(root, "vendor/three/build/three.module.js"))) {
    throw new Error("3D の部品がない。add-three.mjs を先に実行する");
  }

  const out = path.join(root, "out");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, ".gitignore"), "*\n");
  const work = mkdtempSync(path.join(out, "work-"));
  const browser = await loadPlaywright(root).chromium.launch({
    args: board.screen === "3d" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [],
  });
  try {
    const settings = { fps, work, draft: options.draft, scale: options.draft ? 0.5 : 1, stills: Boolean(options.scene) };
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

    const list = path.join(work, "list.txt");
    writeFileSync(list, videos.map((file) => `file '${path.basename(file)}'\n`).join(""));
    const audio = hasAudio ? await renderAudio(project, schedule, work) : null;
    const merged = path.join(work, "merged.mp4");
    run("ffmpeg", [
      "-y", "-f", "concat", "-safe", "0", "-i", list, ...(audio ? ["-i", audio, "-c:a", "aac", "-b:a", "192k"] : []),
      "-c:v", "copy", "-movflags", "+faststart", merged,
    ]);
    const name = options.scene ? `scenes/${options.scene}.mp4` : options.draft ? "draft.mp4" : "final.mp4";
    const output = path.join(out, name);
    renameSync(merged, output);
    console.log(output);
  } finally {
    await browser.close();
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
