import { rmSync } from "node:fs";
import path from "node:path";
import { loudness, LUFS_TOLERANCE, run, TARGET_LUFS } from "./project.mjs";

export function planVoices(root, board, schedule, languages = [], align = {}) {
  if (!Array.isArray(languages) || new Set(languages).size !== languages.length) throw new Error("voices は重複のない言語タグの配列にする");
  for (const [id, mode] of Object.entries(align)) {
    if (!board.scenes.some(scene => scene.id === id && scene.speech) || !["start", "center", "end"].includes(mode)) {
      throw new Error(`${id}: align は発話のあるシーンに start、center、end で指定する`);
    }
  }
  const tracks = [];
  const errors = [];
  for (const language of languages) {
    if (typeof language !== "string" || Intl.getCanonicalLocales(language)[0] !== language) throw new Error("言語タグが不正");
    const clips = new Map();
    for (const [index, scene] of schedule.scenes.entries()) {
      const speech = board.scenes[index].speech;
      if (speech === undefined) continue;
      const { before, after } = speech;
      if (![before, after].every(n => Number.isFinite(n) && n >= 0)) throw new Error(`${scene.id}: before、after は 0 以上の秒数にする`);
      const file = path.join(root, "voice", language, scene.id + ".wav");
      const probe = run("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=duration", "-of", "json", file]);
      const seconds = Number(JSON.parse(probe.stdout).streams[0]?.duration);
      if (!(seconds > 0 && Number.isFinite(seconds))) throw new Error(`${file}: 音声の長さを取得できない`);
      const required = Math.ceil((before + seconds + after) * board.fps - 1e-8);
      if (required > scene.frames) errors.push(`${language}/${scene.id}: ${required - scene.frames} フレーム不足、最低 ${required} フレーム必要`);
      const spare = Math.max(0, scene.duration - before - seconds - after);
      const ratio = { start: 0, center: 0.5, end: 1 }[align[scene.id] ?? "start"];
      const start = scene.start + before + spare * ratio;
      clips.set(scene.id, { file, start, end: start + seconds, spare });
    }
    if (!clips.size) throw new Error("speech を指定したシーンがない");
    tracks.push({ language, clips });
  }
  if (errors.length) throw new Error(errors.join("\n"));
  return tracks;
}

// 映像の時刻は固定。音声は 48 kHz のサンプル単位で置き、末尾を無音で埋める。
export function mixVoice(track, video, hasBed, duration, dir) {
  const clips = [...track.clips.values()];
  const args = ["-v", "error"];
  const filters = [];
  const labels = [];
  for (const [i, clip] of clips.entries()) {
    if (!Number.isFinite(loudness(clip.file).peak)) throw new Error(`${clip.file}: 音量を測定できない`);
    args.push("-i", clip.file);
    filters.push(`[${i}:a:0]aresample=48000,adelay=${Math.round(clip.start * 48000)}S:all=1[v${i}]`);
    labels.push(`[v${i}]`);
  }
  if (hasBed) {
    args.push("-i", video);
    filters.push(`[${clips.length}:a:0]volume=-12dB[bed]`);
    labels.push("[bed]");
  }
  const samples = Math.round(duration * 48000);
  filters.push(`${labels.join("")}amix=inputs=${labels.length}:normalize=0,apad=whole_len=${samples},atrim=end_sample=${samples}[mix]`);
  const raw = path.join(dir, track.language + ".mix.wav");
  run("ffmpeg", [...args, "-filter_complex", filters.join(";"), "-map", "[mix]", "-ac", "2", "-c:a", "pcm_f32le", raw]);
  const level = loudness(raw).integrated;
  if (!Number.isFinite(level) || level <= -70) throw new Error(`${track.language}: 発話の音量を確認する`);
  const file = `audio.${track.language}.wav`;
  const output = path.join(dir, file);
  run("ffmpeg", ["-v", "error", "-i", raw, "-af", `volume=${TARGET_LUFS - level}dB,alimiter=limit=0.8:level=false:latency=1`, output]);
  rmSync(raw);
  const { integrated, peak } = loudness(output);
  if (!(Math.abs(integrated - TARGET_LUFS) <= LUFS_TOLERANCE && peak <= -0.5)) throw new Error(`${file}: 音量が基準外`);
  return { language: track.language, file };
}
