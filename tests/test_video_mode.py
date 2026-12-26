import json
import re
import shutil
import subprocess
import tempfile
import unittest
import wave
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MODE = ROOT / "skills/video-mode"
SCENE = "<body><h1>%s</h1><script>window.seek = (t) => { %s }</script>"
MOVE = "document.querySelector('h1').style.marginLeft = `${t * 100}px`"


def tools_available():
    if not all(shutil.which(name) for name in ("node", "ffmpeg", "ffprobe")):
        return False
    return subprocess.run(["node", "-e", "require('playwright')"], capture_output=True).returncode == 0


class VideoModeDefinitionTests(unittest.TestCase):
    def test_mode_is_exposed_only_when_invoked(self):
        manifest = json.loads((ROOT / ".codex-plugin/plugin.json").read_text(encoding="utf-8"))
        self.assertIn("./skills/video-mode", manifest["skills"])
        entry = (MODE / "SKILL.md").read_text(encoding="utf-8")
        self.assertIn("disable-model-invocation: true", entry.split("---\n", 2)[1].splitlines())
        self.assertIn("allow_implicit_invocation: false", (MODE / "agents/openai.yaml").read_text(encoding="utf-8"))

    def test_playbooks_are_reachable_from_the_entry(self):
        entry = (MODE / "SKILL.md").read_text(encoding="utf-8")
        routes = re.findall(r"\]\((playbooks/[^)]+\.md)\)", entry)
        self.assertCountEqual(routes, [f"playbooks/{path.name}" for path in (MODE / "playbooks").glob("*.md")])

    def test_referenced_files_exist(self):
        for document in MODE.rglob("*.md"):
            text = document.read_text(encoding="utf-8")
            links = [document.parent / link.split("#")[0] for link in re.findall(r"\]\(([^)]+)\)", text) if "://" not in link]
            tools = [MODE / tool for tool in re.findall(r"(?:workflows|scripts)/[a-z-]+\.m?js", text)]
            for path in links + tools:
                with self.subTest(document=document.name, path=path.name):
                    self.assertTrue(path.is_file())


@unittest.skipUnless(shutil.which("node"), "node が必要")
class WorkflowTests(unittest.TestCase):
    HARNESS = """
    const source = require('fs').readFileSync(process.argv[1], 'utf8').replace('export const meta', 'const meta')
    const [args, replies] = process.argv.slice(2).map(JSON.parse), calls = []
    const agent = async (prompt, { label }) => {
      calls.push({ label, prompt })
      const queue = replies[label.startsWith('レビュー') ? 'レビュー' : label]
      return queue?.length ? queue.shift() : { done: true, summary: label }
    }
    const parallel = (tasks) => Promise.all(tasks.map((task) => task().catch(() => null)))
    const Body = Object.getPrototypeOf(async function () {}).constructor
    new Body('args', 'agent', 'parallel', 'phase', 'log', source)(args, agent, parallel, () => {}, () => {})
      .then((result) => ({ result }), (error) => ({ error: error.message }))
      .then((outcome) => console.log(JSON.stringify({ calls, ...outcome })))
    """

    def run_workflow(self, name, replies, **args):
        """agent などを差し替えて動かし、依頼した担当と結果を返す。"""
        base = {"skill": "/s", "project": "/p", "screen": "2d", "scenes": ["a", "b"], "brief": "x"}
        done = subprocess.run(
            ["node", "-e", self.HARNESS, str(MODE / "workflows" / name), json.dumps(base | args), json.dumps(replies)],
            capture_output=True, text=True, check=True,
        )
        run = json.loads(done.stdout)
        run["labels"] = [call["label"] for call in run["calls"]]
        return run

    def review(self, *targets, rendered=True):
        issues = [{"target": target, "problem": "p", "evidence": "e"} for target in targets]
        return {"rendered": rendered, "summary": "s", "issues": issues}

    def targets(self, run):
        return [issue["target"] for issue in run["result"]["unresolved"]]

    def test_only_reported_parts_are_fixed(self):
        run = self.run_workflow("build.js", {"レビュー": [self.review("b"), self.review()]})
        self.assertEqual(run["labels"], ["共通の見た目", "シーン:a", "シーン:b", "音", "レビュー 1", "修正:b", "レビュー 2"])
        self.assertEqual(self.targets(run), [])
        self.assertNotIn("blocked", run["result"])

    def test_remaining_issues_are_returned_after_the_fix_limit(self):
        run = self.run_workflow("build.js", {"レビュー": [self.review("a")] * 3})
        self.assertEqual(run["labels"].count("修正:a"), 2)
        self.assertEqual(self.targets(run), ["a"])

    def test_only_requested_targets_are_rebuilt(self):
        run = self.run_workflow("build.js", {"レビュー": [self.review()]}, targets=["b"], request="文字を大きく")
        self.assertEqual(run["labels"], ["シーン:b", "レビュー 1"])
        self.assertIn("文字を大きく", run["calls"][0]["prompt"])
        self.assertIn("targets", self.run_workflow("build.js", {}, targets=["c"])["error"])

    def test_issues_outside_the_requested_targets_are_returned_unfixed(self):
        run = self.run_workflow("build.js", {"レビュー": [self.review("a", "theme")]}, targets=["b"])
        self.assertEqual(run["labels"], ["シーン:b", "レビュー 1"])
        self.assertEqual(self.targets(run), ["a", "theme"])

    def test_empty_targets_only_repeat_the_review(self):
        run = self.run_workflow("build.js", {"レビュー": [self.review("a")]}, targets=[])
        self.assertEqual(run["labels"], ["レビュー 1"])
        self.assertEqual(self.targets(run), ["a"])

    def test_every_worker_receives_the_request(self):
        run = self.run_workflow(
            "build.js", {"シーン:b": [None], "レビュー": [self.review(), self.review()]}, targets=["b"], request="文字を大きく"
        )
        self.assertEqual(run["labels"], ["シーン:b", "レビュー 1", "修正:b", "レビュー 2"])
        for call in run["calls"]:
            with self.subTest(label=call["label"]):
                self.assertIn("文字を大きく", call["prompt"])

    def test_stopped_workers_are_never_reported_as_complete(self):
        for reply in (None, {"done": False, "summary": "失敗"}):
            with self.subTest(reply=reply):
                failed = self.run_workflow(
                    "build.js", {"シーン:a": [reply], "修正:a": [reply] * 2, "レビュー": [self.review()] * 3}
                )
                self.assertEqual(self.targets(failed), ["a"])
                theme = self.run_workflow("build.js", {"共通の見た目": [reply]})
                self.assertEqual(theme["labels"], ["共通の見た目"])
                self.assertIn("blocked", theme["result"])
                self.assertEqual(self.targets(theme), ["theme", "a", "b", "audio"])

    def test_failed_reviews_are_blocked_and_keep_known_issues(self):
        stopped = self.run_workflow("build.js", {"レビュー": [self.review("b"), None]})
        self.assertIn("blocked", stopped["result"])
        self.assertEqual(self.targets(stopped), ["b"])
        unrendered = self.run_workflow("build.js", {"レビュー": [self.review(rendered=False)]})
        self.assertIn("blocked", unrendered["result"])

    def test_existing_files_are_kept_even_without_a_request(self):
        run = self.run_workflow("build.js", {"レビュー": [self.review()]}, targets=["theme"])
        self.assertIn("ほかは変えない", run["calls"][0]["prompt"])

    def test_plan_requires_a_brief_or_a_request(self):
        run = self.run_workflow("plan.js", {}, brief=None)
        self.assertEqual(run["labels"], [])
        self.assertIn("brief", run["error"])

    def test_plan_revises_the_existing_storyboard(self):
        board = {"validated": True, "scenes": ["a"], "reason": "", "assumptions": []}
        run = self.run_workflow("plan.js", {"絵コンテの修正": [board]}, screen="3d", request="3D にする")
        self.assertEqual(run["labels"], ["絵コンテの修正"])
        self.assertIn("3D にする", run["calls"][0]["prompt"])
        self.assertEqual(run["result"], board)

    def test_plan_requires_a_validated_storyboard(self):
        board = {"validated": True, "scenes": ["a"], "reason": "", "assumptions": []}
        self.assertEqual(self.run_workflow("plan.js", {"絵コンテ": [board]})["result"], board)
        for reply in (None, board | {"validated": False}):
            with self.subTest(reply=reply):
                self.assertIn("絵コンテ", self.run_workflow("plan.js", {"絵コンテ": [reply]})["error"])


TONE = "0.2 * Math.sin(i * 0.05)"


@unittest.skipUnless(tools_available(), "node、ffmpeg、Playwright が必要")
class RenderTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="video %d ")
        self.addCleanup(tmp.cleanup)
        self.project = Path(tmp.name)
        (self.project / "scenes").mkdir()
        self.board = {
            "title": "t", "screen": "2d", "width": 320, "height": 180, "fps": 10, "style": "", "audio": "tone",
            "scenes": [{"id": name, "duration": 1, "text": [f"Hi {name}"], "visual": ""} for name in ("a", "b")],
        }
        self.write(MOVE)
        self.write_audio(TONE)

    def write(self, script):
        (self.project / "storyboard.json").write_text(json.dumps(self.board), encoding="utf-8")
        for name in ("a", "b"):
            (self.project / f"scenes/{name}.html").write_text(SCENE % (f"Hi {name}", script), encoding="utf-8")

    def write_audio(self, sample):
        (self.project / "audio.mjs").write_text(
            "export default ({ sampleRate, length }) => { const c = Float32Array.from({ length }, (_, i) => %s); return [c, c] }"
            % sample,
            encoding="utf-8",
        )

    def node(self, script, *args):
        return subprocess.run(
            ["node", str(MODE / "scripts" / script), str(self.project), *args], capture_output=True, text=True, timeout=50
        )

    def assertRenderFails(self, message, *args):
        rendered = self.node("render.mjs", *args)
        self.assertEqual(rendered.returncode, 1)
        self.assertIn(message, rendered.stderr)

    def pixel(self, seconds):
        accurate = "scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int"
        done = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", str(seconds), "-i", str(self.project / "out/final.mp4"), "-frames:v", "1",
             "-vf", f"{accurate},format=rgb24,crop=1:1:300:160", "-f", "rawvideo", "-"],
            capture_output=True, check=True,
        )
        return tuple(done.stdout)

    def assertColor(self, seconds, expected):
        actual = self.pixel(seconds)
        self.assertEqual(len(actual), 3)
        self.assertLessEqual(max(abs(a - b) for a, b in zip(actual, expected)), 1, actual)

    def test_renders_scenes_in_order_and_passes_the_check(self):
        self.board["scenes"][0]["duration"] = 1.1
        self.board["scenes"][1]["duration"] = 1.2
        self.board["fps"] = 30
        self.write(MOVE + "; document.body.style.background = scene.id === 'a' ? '#0E1116' : '#FFB84D'")
        for flags in (["--draft"], []):
            with self.subTest(flags=flags):
                rendered = self.node("render.mjs", *flags)
                self.assertEqual(rendered.returncode, 0, rendered.stderr)
                checked = self.node("check.mjs", *flags)
                self.assertEqual(checked.returncode, 0, checked.stdout + checked.stderr)
                self.assertEqual(len(list((self.project / "out/stills").glob("*.png"))), 6)
        self.assertColor(0.5, (0x0E, 0x11, 0x16))
        self.assertColor(1.8, (0xFF, 0xB8, 0x4D))

    def test_shared_cuts_and_language_specific_audio_and_subtitles(self):
        self.board["scenes"][0].update(duration=1.6, speech={"before": 0.2, "after": 0.3})
        self.write(MOVE)
        for language, seconds in [("en", 0.6), ("ja", 1.06), ("fr", 2)]:
            folder = self.project / "voice" / language
            folder.mkdir(parents=True)
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"sine=d={seconds}", str(folder / "a.wav")], check=True)
        config = {"voices": ["ja", "en", "fr"], "align": {"a": "end"},
                  "targets": [{"id": "one", "languages": ["ja", "en"], "format": "srt"}],
                  "cues": [{"scene": "a", "text": {"ja": "ありがとう", "en": "Thanks"}},
                           {"scene": "b", "text": {"ja": "またね", "en": "Bye"}}]}
        delivery = self.project / "delivery.json"
        delivery.write_text(json.dumps(config))
        self.assertIn("fr/a: 9 フレーム不足", self.node("deliver.mjs", "--validate").stderr)
        config["voices"].pop()
        delivery.write_text(json.dumps(config))
        self.assertIn("en/a:", self.node("deliver.mjs", "--validate").stdout)
        for script in ("render.mjs", "check.mjs", "deliver.mjs"):
            result = self.node(script)
            self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        folder = Path(result.stdout.strip()).parent
        manifest = json.loads((folder / "manifest.json").read_text())
        self.assertEqual(manifest["video"]["language"], "ja")
        for lang, start in [("ja", "00,240"), ("en", "00,700")]:
            captions = (folder / f"captions.{lang}.srt").read_text()
            self.assertIn(f"00:00:{start} --> 00:00:01,300", captions)
            self.assertIn("00:00:01,600 --> 00:00:02,600", captions)
            with wave.open(str(folder / f"audio.{lang}.wav")) as audio:
                self.assertEqual(audio.getnframes(), 124800)

        def video_hash(file):
            return subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(file), "-map", "0:v", "-c", "copy", "-f", "hash", "-"])
        self.assertEqual(video_hash(folder / "video.mp4"), video_hash(self.project / "out/final.mp4"))

    def test_delivery_reuses_checked_video_and_rejects_stale_inputs(self):
        config = self.project / "delivery.json"
        cue = {"scene": "b", "from": 2, "to": 9, "text": {"ja": "ありがとう", "en": "Thanks"}}
        targets = [{"id": "one", "languages": ["ja", "en"], "format": "srt", "embed": True},
                   {"id": "two", "languages": ["en"], "format": "vtt"}]

        def save(cues):
            config.write_text(json.dumps({"cues": cues, "targets": targets}))

        def deliver():
            result = self.node("deliver.mjs")
            self.assertEqual(result.returncode, 0, result.stderr)
            return Path(result.stdout.strip()).parent

        save([cue])
        self.assertEqual(self.node("deliver.mjs", "--validate").returncode, 0)
        self.assertEqual(self.node("render.mjs").returncode, 0)
        self.assertIn("check.mjs", self.node("deliver.mjs").stderr)
        self.assertEqual(self.node("check.mjs").returncode, 0)
        first = deliver()
        manifest = json.loads((first / "manifest.json").read_text())
        self.assertEqual([len(t["tracks"]) for t in manifest["deliveries"]], [2, 1])
        embedded = first / manifest["deliveries"][0]["video"]
        streams = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(embedded)])
        self.assertEqual([s["codec_type"] for s in json.loads(streams)["streams"]], ["video", "audio", "subtitle", "subtitle"])
        self.assertIn("00:00:01,200 --> 00:00:01,900", (first / "captions.ja.srt").read_text())
        self.assertIn("00:00:01.200", (first / "captions.en.vtt").read_text())
        for invalid in ([cue, cue], [cue | {"to": 11}], [cue | {"text": {"ja": "ありがとう"}}]):
            save(invalid)
            self.assertNotEqual(self.node("deliver.mjs").returncode, 0)
        cue["text"]["en"] = "Thank you"
        save([cue])
        second = deliver()
        self.assertEqual((first / "video.mp4").read_bytes(), (second / "video.mp4").read_bytes())
        self.assertIn("Thanks", (first / "captions.en.srt").read_text())
        self.assertIn("Thank you", (second / "captions.en.srt").read_text())
        self.write(MOVE + "; void 0")
        self.assertIn("制作物が変わった", self.node("deliver.mjs").stderr)
        self.write(MOVE)
        (self.project / "out/final.mp4").write_bytes(b"changed")
        self.assertIn("動画が変わった", self.node("deliver.mjs").stderr)

    def test_check_rejects_stale_or_failed_renders(self):
        self.assertEqual(self.node("render.mjs").returncode, 0)
        self.write(MOVE + "; void 0")
        checked = self.node("check.mjs")
        self.assertEqual(checked.returncode, 1)
        self.assertIn("NG 制作物との一致", checked.stdout)
        self.write("throw new Error('boom')")
        self.assertRenderFails("boom")
        self.assertIn("書き出しが完了していない", self.node("check.mjs").stderr)

    def test_check_measures_the_actual_video(self):
        self.write(MOVE)
        self.assertEqual(self.node("render.mjs").returncode, 0)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=black:s=160x90:r=5:d=1", "-f", "lavfi",
             "-i", "sine=d=1", "-af", "volume=0.01", str(self.project / "out/final.mp4")],
            check=True,
        )
        output = self.node("check.mjs").stdout
        for name in ("解像度", "フレームレート", "映像の尺", "音声の尺", "音量", "0.5 秒以上の黒画面"):
            with self.subTest(name=name):
                self.assertIn(f"NG {name}:", output)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=red:d=1", str(self.project / "out/final.mp4")], check=True
        )
        self.assertIn("NG 音声の有無", self.node("check.mjs").stdout)

    def test_ignores_small_repaint_differences(self):
        self.write(
            "window.n = (window.n ?? 0) + 1; const h = document.querySelector('h1');"
            "h.style.cssText = `width: 60px; background: rgb(${window.n % 9}, 0, 0); height: 4px`"
        )
        rendered = self.node("render.mjs", "--scene", "a")
        self.assertEqual(rendered.returncode, 0, rendered.stderr)

    def test_disables_will_change_that_blurs_zoomed_shapes(self):
        # ぼやけは大きく複雑な画面でだけ起き、小さな例では再現しないため、原因の指定が無効なことを確かめる。
        self.write(
            "document.body.style.willChange = 'transform';"
            "window.seek = () => { const value = getComputedStyle(document.body).willChange;"
            " if (value !== 'auto') throw new Error(`will-change: ${value}`); };"
        )
        rendered = self.node("render.mjs", "--draft", "--scene", "a")
        self.assertEqual(rendered.returncode, 0, rendered.stderr)

    def test_rejects_scenes_that_break_the_contract(self):
        cases = {
            "に戻すと画面が変わる": "window.n = (window.n ?? 0) + 9; document.querySelector('h1').style.marginLeft = `${window.n % 90}px`",
            "0.80 秒に戻すと画面が変わる": "if (t > 0.6) document.body.style.background = `rgb(${Math.random() * 255}, 0, 0)`",
            "秒に戻すと画面が変わる": "window.n = (window.n ?? 0) + 1; const h = document.querySelector('h1');"
            "h.style.cssText = `width: 60px; height: 4px; background: ${window.n % 9 < 5 ? 'white' : 'black'}`",
            "外部への通信": "fetch('https://example.com/').catch(() => {})",
            "boom": "if (t > 0.4) throw new Error('boom')",
            "shader": "console.error('shader')",
            "CSS transition": "const s = document.body.style; s.transition = 'opacity 1s'; s.opacity = 1 - t / 2",
            "WebGL": "document.createElement('canvas').getContext('webgl2')",
            "表示されない文言: Hi a": "document.querySelector('h1').style.marginLeft = '310px'",
        }
        for message, script in cases.items():
            with self.subTest(message=message):
                self.write(script)
                self.assertRenderFails(message, "--scene", "a")
                self.assertEqual(list((self.project / "out/scenes").iterdir()), [])

    def test_accepts_valid_ways_to_show_text(self):
        (self.project / "scenes/a.html").write_text(
            "<body><h1 style='text-transform: uppercase'><ruby>H<rt>えいち</rt></ruby><span>i</span> <b></b></h1><script>"
            "window.ready = new Promise((resolve) => setTimeout(() => { document.querySelector('b').textContent = 'a'; resolve() }, 300));"
            "const start = [Date(), new Date().getTime(), performance.now()].join();"
            "window.seek = () => { document.body.dataset.same = start === [Date(), new Date().getTime(), performance.now()].join();"
            " if (document.body.dataset.same !== 'true') throw new Error('clock') }</script>",
            encoding="utf-8",
        )
        (self.project / "assets").mkdir()
        (self.project / "assets/link").symlink_to(self.project / "scenes")
        rendered = self.node("render.mjs", "--scene", "a")
        self.assertEqual(rendered.returncode, 0, rendered.stderr)

    def test_reports_a_missing_module_instead_of_waiting_for_ready(self):
        (self.project / "scenes/a.html").write_text(
            "<script>window.ready = new Promise(() => {})</script><script type=module>import '/missing.js'</script>",
            encoding="utf-8",
        )
        self.assertRenderFails("a: ファイルがない: /missing.js", "--scene", "a")
        self.write("new Image().src = '/a%E0.png'")
        self.assertRenderFails("ファイルがない: /a%E0.png", "--scene", "a")

    def test_normalizes_or_rejects_audio(self):
        for sample, message in {
            "0.01 * Math.sin(i * 0.05)": None,
            "i === 100 ? NaN : 0.1": "数値ではない",
            "0": "無音",
            "i % 24000 < 20 ? 1 : 0": "揃えられない",
        }.items():
            with self.subTest(sample=sample):
                self.write_audio(sample)
                if message:
                    self.assertRenderFails(message, "--audio")
                else:
                    self.assertEqual(self.node("render.mjs", "--audio").returncode, 0)

    def test_renders_webgl_reproducibly_in_3d(self):
        self.board["screen"] = "3d"
        self.write(
            "const c = window.c ??= document.body.appendChild(document.createElement('canvas'));"
            "const gl = c.getContext('webgl2', { preserveDrawingBuffer: true });"
            "gl.clearColor(t, 0.5, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT)"
        )
        self.assertRenderFails("add-three.mjs", "--draft")
        library = self.project / "vendor/three/build/three.module.js"
        library.parent.mkdir(parents=True)
        library.touch()
        rendered = self.node("render.mjs", "--draft")
        self.assertEqual(rendered.returncode, 0, rendered.stderr)

    def test_validates_the_channel_with_and_without_a_storyboard(self):
        texts = {key: "x" for key in ("id", "revision", "name", "concept", "audience", "look", "audio")}
        size = {"width": 320, "height": 180, "fps": 10, "minDuration": 2, "maxDuration": 2}
        channel = texts | {"criteria": [], "format": size}
        video = {"revision": "1", "title": "t", "premise": "p", "structure": "s", "feedback": []}
        broken = {
            "concept": (channel | {"concept": ""}, video),
            "criteria": (channel | {"criteria": None}, video),
            "format.fps": (channel | {"format": size | {"fps": None}}, video),
            "revision": (None, video),
            "history/v.json": (channel, video | {"structure": ""}),
        }
        mismatched = {
            "height は 320": channel | {"format": size | {"height": 320}},
            "チャンネルの尺": channel | {"format": size | {"minDuration": 1, "maxDuration": 1.9}},
        }

        def validate(settings, record):
            (self.project / "history").mkdir(exist_ok=True)
            (self.project / "history/v.json").write_text(json.dumps(record), encoding="utf-8")
            (self.project / "channel.json").write_text(json.dumps(settings), encoding="utf-8")
            done = self.node("render.mjs", "--validate")
            self.assertEqual(done.returncode, 1 if done.stderr else 0)
            return done.stderr

        self.assertEqual(validate(channel, video), "")
        for message, settings in mismatched.items():
            with self.subTest(message=message):
                self.assertIn(message, validate(settings, video))
        for exists in (True, False):
            if not exists:
                (self.project / "storyboard.json").unlink()
                self.assertEqual(validate(channel, video), "")
            for message, files in broken.items():
                with self.subTest(message=message, storyboard=exists):
                    self.assertIn(message, validate(*files))

    def test_rejects_invalid_storyboard(self):
        for scene, message in {"../a": "不正なシーン ID", "audio": "使えない名前", "a": "重複"}.items():
            with self.subTest(scene=scene):
                self.board["scenes"][1]["id"] = scene
                (self.project / "storyboard.json").write_text(json.dumps(self.board), encoding="utf-8")
                self.assertIn(message, self.node("render.mjs", "--validate").stderr)


if __name__ == "__main__":
    unittest.main()
