import { planVoices, mixVoice } from "./voices.mjs";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileHash, inputsHash, loadProject, parseArgs, run, timeline } from "./project.mjs";

function timestamp(seconds, format) {
  const ms = Math.round(seconds * 1000);
  const parts = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
  return parts.map(n => String(n).padStart(2, "0")).join(":") +
    (format === "srt" ? "," : ".") + String(ms % 1000).padStart(3, "0");
}

function subtitles(cues, format) {
  const blocks = cues.map(({ start, end, text }, i) => {
    const line = format === "vtt" ? text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") : text;
    return `${i + 1}\n${timestamp(start, format)} --> ${timestamp(end, format)}\n${line}`;
  });
  return (format === "vtt" ? "WEBVTT\n\n" : "") + blocks.join("\n\n") + "\n";
}

function compile(config, schedule, fps, voices) {
  const { cues = [], targets } = config;
  if (!Array.isArray(targets) || !targets.length || !Array.isArray(cues)) throw new Error("targets と cues の配列が必要");
  const scenes = new Map(schedule.scenes.map(scene => [scene.id, scene]));
  const voiceByLanguage = new Map(voices.map(track => [track.language, track.clips]));
  const timed = cues.map(({ scene, from = 0, to, text }, i) => {
    const item = scenes.get(scene);
    const end = to === undefined ? item?.frames : to;
    if (!item || !Number.isInteger(from) || !Number.isInteger(end) || from < 0 || from >= end || end > item.frames) {
      throw new Error(`字幕 ${i + 1}: シーンかフレーム範囲が不正`);
    }
    const first = Math.round(item.start * fps);
    return { scene, followSpeech: !Object.hasOwn(cues[i], "from") && to === undefined,
      start: (first + from) / fps, end: (first + end) / fps, text };
  });
  const files = new Map();
  const ids = new Set();
  const deliveries = targets.map(({ id, languages = [], format, embed = false }) => {
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(id) || ids.has(id)) throw new Error("配信先 id が不正または重複");
    ids.add(id);
    if (!Array.isArray(languages) || new Set(languages).size !== languages.length) throw new Error(`${id}: languages が不正または重複`);
    if (languages.length && (!timed.length || !["srt", "vtt"].includes(format))) throw new Error(`${id}: 字幕と srt または vtt が必要`);
    const tracks = languages.map(language => {
      if (typeof language !== "string" || Intl.getCanonicalLocales(language)[0] !== language) throw new Error(`言語タグが不正: ${language}`);
      const file = `captions.${language}.${format}`;
      let previous = 0;
      const translated = timed.map((cue, i) => {
        const { start, end } = (cue.followSpeech && voiceByLanguage.get(language)?.get(cue.scene)) || cue;
        if (start < previous - 1e-8) throw new Error(`${language}: 字幕が重複または逆順`);
        previous = end;
        const { text } = cue;
        const line = text?.[language];
        if (typeof line !== "string" || !line.trim() || /[\r\n\0]|-->|[<>]/.test(line)) throw new Error(`字幕 ${i + 1}: ${language} のプレーンテキストが必要`);
        return { start, end, text: line.trim() };
      });
      files.set(file, subtitles(translated, format));
      return { language, format, file };
    });
    if (typeof embed !== "boolean" || (embed && !tracks.length)) throw new Error(`${id}: embed は字幕がある場合だけ true にできる`);
    return { id, tracks, video: embed ? `video.${id}.mp4` : "video.mp4" };
  });
  return { files, deliveries };
}

function main() {
  const { project, options } = parseArgs(process.argv.slice(2), { validate: "flag" });
  const { root, board } = loadProject(project);
  const out = path.join(root, "out");
  const config = JSON.parse(readFileSync(path.join(root, "delivery.json"), "utf8"));
  const schedule = timeline(board, board.fps);
  const voices = planVoices(root, board, schedule, config.voices, config.align);
  const { files, deliveries } = compile(config, schedule, board.fps, voices);
  if (options.validate) {
    for (const { language, clips } of voices) {
      for (const [id, clip] of clips) console.log(`${language}/${id}: ${clip.start.toFixed(3)}〜${clip.end.toFixed(3)} 秒、余り ${clip.spare.toFixed(3)} 秒`);
    }
    return console.log(`OK ${deliveries.length} 配信先、字幕 ${files.size} ファイル`);
  }

  const video = path.join(out, "final.mp4");
  const receipt = video + ".checked";
  if (!existsSync(receipt)) throw new Error("本番の check.mjs を先に実行する");
  const { inputs, sha256 } = JSON.parse(readFileSync(receipt, "utf8"));
  if (inputs !== inputsHash(root)) throw new Error("検査後に制作物が変わった。再度書き出して検査する");
  const base = path.join(out, "deliveries");
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(path.join(base, "build-"));
  try {
    const copy = path.join(dir, voices.length ? "source.mp4" : "video.mp4");
    copyFileSync(video, copy);
    if (fileHash(copy) !== sha256) throw new Error("検査後に動画が変わった");
    const audio = voices.map(track => mixVoice(track, copy, board.audio !== null, schedule.duration, dir));
    const master = path.join(dir, "video.mp4");
    if (audio.length) {
      run("ffmpeg", ["-v", "error", "-i", copy, "-i", path.join(dir, audio[0].file), "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", master]);
      rmSync(copy);
    }
    for (const [name, body] of files) writeFileSync(path.join(dir, name), body);
    for (const { video, tracks } of deliveries) {
      if (video === "video.mp4") continue;
      run("ffmpeg", [
        "-v", "error", "-i", master, ...tracks.flatMap(track => ["-i", path.join(dir, track.file)]),
        "-map", "0:v:0", "-map", "0:a?", ...tracks.flatMap((_, i) => ["-map", `${i + 1}:s:0`]),
        ...tracks.flatMap((track, i) => [`-metadata:s:s:${i}`, `handler_name=${track.language}`]),
        "-c:v", "copy", "-c:a", "copy", "-c:s", "mov_text", "-movflags", "+faststart", path.join(dir, video),
      ]);
    }
    const manifest = {
      version: 1, audio, video: { file: "video.mp4", language: audio[0]?.language, sha256: fileHash(master), width: board.width, height: board.height, fps: board.fps, duration: schedule.duration },
      deliveries,
    };
    const output = path.join(dir, "manifest.json");
    writeFileSync(output, JSON.stringify(manifest, null, 2) + "\n");
    console.log(output);
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
