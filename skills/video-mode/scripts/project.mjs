import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const TARGET_LUFS = -14;
export const LUFS_TOLERANCE = 2;
const RESERVED_IDS = ["audio", "theme"];
const GENERATED = ["out", "vendor", "node_modules"];

export function outputSettings(board, draft) {
  return draft
    ? { name: "draft.mp4", fps: Math.min(15, board.fps), scale: 0.5 }
    : { name: "final.mp4", fps: board.fps, scale: 1 };
}

export function fileHash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function inputsHash(root) {
  const hash = createHash("sha256");
  const visit = (directory) => {
    const entries = readdirSync(path.join(root, directory), { withFileTypes: true });
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const name = path.join(directory, entry.name);
      if (entry.name.startsWith(".") || name === "delivery.json" || GENERATED.includes(name)) continue;
      if (name === "voice") continue;
      if (entry.isDirectory()) visit(name);
      else if (statSync(path.join(root, name), { throwIfNoEntry: false })?.isFile()) {
        hash.update(`${name}\0`).update(readFileSync(path.join(root, name)));
      }
    }
  };
  visit("");
  return hash.digest("hex");
}

const isText = (value) => typeof value === "string" && value.trim() !== "";
const isTextList = (value) => Array.isArray(value) && value.every(isText);

function readJson(root, name) {
  try {
    return JSON.parse(readFileSync(path.join(root, name), "utf8"));
  } catch (error) {
    throw new Error(`${name}: ${error.code === "ENOENT" ? "ファイルがない" : error.message}`);
  }
}

function assertValid(errors) {
  if (errors.length) throw new Error(errors.join("\n"));
}

export function loadChannel(root) {
  if (!existsSync(path.join(root, "channel.json"))) return null;
  const channel = readJson(root, "channel.json") ?? {};
  const errors = [];
  for (const key of ["id", "revision", "name", "concept", "audience", "look", "audio"]) {
    if (!isText(channel[key])) errors.push(`channel.json: ${key} が必要`);
  }
  if (!isTextList(channel.criteria)) errors.push("channel.json: criteria は文字列の配列にする。未定なら空にする");
  for (const key of ["width", "height", "fps", "minDuration", "maxDuration"]) {
    if (!(Number.isFinite(channel.format?.[key]) && channel.format[key] > 0)) errors.push(`channel.json: format.${key} は正の数にする`);
  }
  const history = path.join(root, "history");
  for (const name of existsSync(history) ? readdirSync(history).filter((file) => file.endsWith(".json")) : []) {
    const video = readJson(root, `history/${name}`);
    if (!["revision", "title", "premise", "structure"].every((key) => isText(video?.[key])) || !isTextList(video.feedback)) {
      errors.push(`history/${name}: revision、title、premise、structure と、feedback の配列が必要`);
    }
  }
  assertValid(errors);
  return channel;
}

function formatErrors({ format }, board) {
  const errors = [];
  for (const key of ["width", "height", "fps"]) {
    if (board[key] !== format[key]) errors.push(`チャンネルの形式と違う: ${key} は ${format[key]}`);
  }
  const { duration } = timeline(board, board.fps);
  if (duration < format.minDuration || duration > format.maxDuration) {
    errors.push(`合計 ${duration.toFixed(2)} 秒が、チャンネルの尺 ${format.minDuration}〜${format.maxDuration} 秒に合わない`);
  }
  return errors;
}

export function loadProject(directory) {
  const root = realpathSync(directory);
  const board = readJson(root, "storyboard.json");
  const errors = [];
  for (const key of ["width", "height"]) {
    if (!Number.isInteger(board[key]) || board[key] <= 0 || board[key] % 4) errors.push(`${key} は 4 の倍数の正の整数にする`);
  }
  if (!Number.isInteger(board.fps) || board.fps < 1 || board.fps > 60) errors.push("fps は 1〜60 の整数にする");
  if (board.audio !== null && typeof board.audio !== "string") errors.push("audio は方針の文字列か null にする");
  if (!["2d", "3d"].includes(board.screen)) errors.push("screen は 2d か 3d にする");
  if (!Array.isArray(board.scenes) || !board.scenes.length) errors.push("scenes が空");
  const ids = new Set();
  for (const scene of board.scenes ?? []) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(scene.id ?? "")) errors.push(`不正なシーン ID: ${scene.id}`);
    if (RESERVED_IDS.includes(scene.id)) errors.push(`シーン ID に使えない名前: ${scene.id}`);
    if (ids.has(scene.id)) errors.push(`シーン ID が重複: ${scene.id}`);
    ids.add(scene.id);
    if (!Number.isFinite(scene.duration) || scene.duration <= 0) errors.push(`${scene.id}: duration は正の秒数にする`);
    if (!Array.isArray(scene.text) || scene.text.some((text) => typeof text !== "string") || typeof scene.visual !== "string") errors.push(`${scene.id}: 文字列の配列 text と visual が必要`);
  }
  assertValid(errors);
  const channel = loadChannel(root);
  if (channel) assertValid(formatErrors(channel, board));
  return { root, board };
}

export function timeline(board, fps) {
  let frame = 0;
  const scenes = board.scenes.map((scene) => {
    const frames = Math.max(1, Math.round(scene.duration * fps));
    const item = { id: scene.id, text: scene.text, frames, start: frame / fps, duration: frames / fps };
    frame += frames;
    return item;
  });
  return { scenes, duration: frame / fps };
}

export function loadPlaywright(root) {
  for (const base of [root, process.cwd(), import.meta.dirname]) {
    try {
      return createRequire(path.join(base, "noop.js"))("playwright");
    } catch (error) {
      if (error.code !== "MODULE_NOT_FOUND") throw error;
    }
  }
  throw new Error("Playwright が見つからない。制作場所か NODE_PATH から読み込めるようにする");
}

export function run(command, args) {
  const done = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (done.error) throw done.error;
  if (done.status !== 0) throw new Error(`${command} が失敗\n${done.stderr.slice(-2000)}`);
  return done;
}

export function loudness(file) {
  const { stderr } = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
  const value = (pattern) => Number(summary.match(pattern)?.[1] ?? NaN);
  return { integrated: value(/I:\s+(-?[\d.]+) LUFS/), peak: value(/Peak:\s+(-?[\d.]+) dBFS/) };
}

export function parseArgs(argv, flags) {
  const options = {};
  let project;
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i].replace(/^--/, "");
    if (!argv[i].startsWith("--") && !project) project = argv[i];
    else if (!argv[i].startsWith("--") || !(name in flags)) throw new Error(`不明な引数: ${argv[i]}`);
    else if (flags[name] === "value") {
      if (!argv[i + 1]) throw new Error(`--${name} に値が必要`);
      options[name] = argv[++i];
    } else options[name] = true;
  }
  if (!project) throw new Error("制作場所を指定する");
  return { project, options };
}
