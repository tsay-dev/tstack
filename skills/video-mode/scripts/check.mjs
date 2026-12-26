import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  fileHash, inputsHash, loadProject, loudness, LUFS_TOLERANCE, outputSettings, parseArgs, run, TARGET_LUFS, timeline,
} from "./project.mjs";

function main() {
  const { project, options } = parseArgs(process.argv.slice(2), { draft: "flag" });
  const { root, board } = loadProject(project);
  const { name: fileName, fps, scale } = outputSettings(board, options.draft);
  const file = path.join(root, "out", fileName);
  const receipt = `${file}.checked`;
  rmSync(receipt, { force: true });
  const stamp = `${file}.inputs`;
  if (!existsSync(file) || !existsSync(stamp)) throw new Error(`書き出しが完了していない: ${file}`);
  const schedule = timeline(board, fps);
  const sha256 = fileHash(file);
  const probe = JSON.parse(run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]).stdout);
  const video = probe.streams.find((stream) => stream.codec_type === "video");
  const audio = probe.streams.find((stream) => stream.codec_type === "audio");
  const results = [];
  const check = (name, ok, actual) => results.push({ name, ok, actual });

  const inputs = readFileSync(stamp, "utf8");
  const current = inputs === inputsHash(root);
  check("制作物との一致", current, current ? "最新" : "書き出し後に変更あり");
  check("解像度", video.width === board.width * scale && video.height === board.height * scale, `${video.width}x${video.height}`);
  check("フレームレート", video.avg_frame_rate === `${fps}/1`, video.avg_frame_rate);
  check("映像の尺", Math.abs(Number(video.duration) - schedule.duration) <= 1.5 / fps, `${video.duration} / ${schedule.duration.toFixed(3)} 秒`);
  check("音声の有無", Boolean(audio) === (board.audio !== null), audio ? "あり" : "なし");
  if (audio) {
    check("音声の尺", Math.abs(Number(audio.duration) - schedule.duration) <= 0.1, `${audio.duration} 秒`);
    const { integrated, peak } = loudness(file);
    check("音量", Math.abs(integrated - TARGET_LUFS) <= LUFS_TOLERANCE, `${integrated} LUFS`);
    check("最大音量", peak <= -0.5, `${peak} dBFS`);
  }
  const { stderr } = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-an", "-vf", "blackdetect=d=0.5:pix_th=0.02:pic_th=0.999", "-f", "null", "-"]);
  const black = [...stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((match) => `${match[1]}-${match[2]}`);
  check("0.5 秒以上の黒画面", !black.length, black.join(", ") || "なし");

  const stills = path.join(root, "out", "stills");
  rmSync(stills, { recursive: true, force: true });
  mkdirSync(stills, { recursive: true });
  schedule.scenes.forEach((scene, index) => {
    for (const percent of [10, 50, 90]) {
      const time = scene.start + Math.floor((scene.frames - 1) * percent / 100) / fps;
      const name = `${String(index + 1).padStart(2, "0")}-${scene.id}-${percent}.png`;
      run("ffmpeg", ["-y", "-ss", time.toFixed(4), "-i", file, "-frames:v", "1", "-update", "1", path.join(stills, name)]);
    }
  });

  for (const { name, ok, actual } of results) console.log(`${ok ? "OK" : "NG"} ${name}: ${actual}`);
  console.log(`静止画: ${stills}`);
  if (results.some(({ ok }) => !ok)) process.exitCode = 1;
  else if (fileHash(file) !== sha256 || inputsHash(root) !== inputs) throw new Error("検査中に動画か入力が変わった");
  else writeFileSync(receipt, JSON.stringify({ inputs, sha256 }));
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
