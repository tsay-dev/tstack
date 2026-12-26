import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MODE = ROOT / "skills/video-mode"
SCENE = "<body><h1>Hi</h1><script>window.seek = (t) => { %s }</script>"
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
    def run_build(self, reviews):
        """agent などを差し替えて build.js を動かし、起動した担当と結果を返す。"""
        harness = """
        const source = require('fs').readFileSync(process.argv[1], 'utf8').replace('export const meta', 'const meta')
        const reviews = JSON.parse(process.argv[2]), labels = []
        const agent = async (prompt, { label }) => {
          labels.push(label)
          return label.startsWith('レビュー') ? reviews.shift() : { done: true, summary: label }
        }
        const parallel = (tasks) => Promise.all(tasks.map((task) => task()))
        const Body = Object.getPrototypeOf(async function () {}).constructor
        new Body('args', 'agent', 'parallel', 'phase', 'log', source)(
          { skill: '/s', project: '/p', screen: '2d', scenes: ['a', 'b'] }, agent, parallel, () => {}, () => {},
        ).then((result) => console.log(JSON.stringify({ labels, result })))
        """
        done = subprocess.run(
            ["node", "-e", harness, str(MODE / "workflows/build.js"), json.dumps(reviews)],
            capture_output=True, text=True, check=True,
        )
        return json.loads(done.stdout)

    def review(self, *targets):
        issues = [{"target": target, "problem": "p", "evidence": "e"} for target in targets]
        return {"rendered": True, "summary": "", "issues": issues}

    def test_only_reported_parts_are_fixed(self):
        run = self.run_build([self.review("b"), self.review()])
        self.assertEqual([label for label in run["labels"] if label.startswith("修正")], ["修正:b"])
        self.assertEqual(run["result"]["unresolved"], [])

    def test_remaining_issues_are_returned_after_the_fix_limit(self):
        run = self.run_build([self.review("a")] * 3)
        self.assertEqual(run["labels"].count("修正:a"), 2)
        self.assertEqual(len(run["result"]["unresolved"]), 1)


@unittest.skipUnless(tools_available(), "node、ffmpeg、Playwright が必要")
class RenderTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.project = Path(tmp.name)
        (self.project / "scenes").mkdir()
        self.board = {
            "title": "t", "screen": "2d", "width": 320, "height": 180, "fps": 10, "style": "", "audio": "tone",
            "scenes": [{"id": name, "duration": 1, "text": ["Hi"], "visual": ""} for name in ("a", "b")],
        }
        self.write(MOVE)
        (self.project / "audio.mjs").write_text(
            "export default ({ sampleRate, duration }) => { const c = Float32Array.from({ length: sampleRate * duration },"
            " (_, i) => 0.2 * Math.sin(i * 0.05)); return [c, c] }",
            encoding="utf-8",
        )

    def write(self, script):
        (self.project / "storyboard.json").write_text(json.dumps(self.board), encoding="utf-8")
        for name in ("a", "b"):
            (self.project / f"scenes/{name}.html").write_text(SCENE % script, encoding="utf-8")

    def node(self, script, *args):
        return subprocess.run(
            ["node", str(MODE / "scripts" / script), str(self.project), *args], capture_output=True, text=True
        )

    def test_renders_video_that_passes_the_check(self):
        for flags in ([], ["--draft"]):
            with self.subTest(flags=flags):
                rendered = self.node("render.mjs", *flags)
                self.assertEqual(rendered.returncode, 0, rendered.stderr)
                checked = self.node("check.mjs", *flags)
                self.assertEqual(checked.returncode, 0, checked.stdout + checked.stderr)
                self.assertEqual(len(list((self.project / "out/stills").glob("*.png"))), 6)

    def test_check_rejects_a_video_that_no_longer_matches(self):
        self.assertEqual(self.node("render.mjs").returncode, 0)
        self.board["scenes"][0]["duration"] = 2
        self.write(MOVE)
        checked = self.node("check.mjs")
        self.assertEqual(checked.returncode, 1)
        self.assertIn("NG 映像の尺", checked.stdout)

    def test_accepts_differences_too_small_to_see(self):
        self.write("window.n = (window.n ?? 0) + 1; document.body.style.background = `rgb(${window.n % 9}, 0, 0)`")
        rendered = self.node("render.mjs", "--scene", "a")
        self.assertEqual(rendered.returncode, 0, rendered.stderr)

    def test_rejects_scenes_that_cannot_be_reproduced(self):
        cases = {
            "同じ時刻に戻すと": "window.n = (window.n ?? 0) + 9; document.querySelector('h1').style.marginLeft = `${window.n}px`",
            "外部への通信": "fetch('https://example.com/').catch(() => {})",
            "boom": "throw new Error('boom')",
        }
        for message, script in cases.items():
            with self.subTest(message=message):
                self.write(script)
                rendered = self.node("render.mjs", "--scene", "a")
                self.assertEqual(rendered.returncode, 1)
                self.assertIn(message, rendered.stderr)

    def test_renders_webgl_reproducibly_in_3d(self):
        self.board["screen"] = "3d"
        self.write(
            "const c = window.c ??= document.body.appendChild(document.createElement('canvas'));"
            "const gl = c.getContext('webgl2', { preserveDrawingBuffer: true });"
            "gl.clearColor(t, 0.5, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT)"
        )
        self.assertIn("add-three.mjs", self.node("render.mjs", "--draft").stderr)
        library = self.project / "vendor/three/build/three.module.js"
        library.parent.mkdir(parents=True)
        library.touch()
        rendered = self.node("render.mjs", "--draft")
        self.assertEqual(rendered.returncode, 0, rendered.stderr)

    def test_rejects_invalid_storyboard(self):
        self.board["scenes"][1]["id"] = "../a"
        (self.project / "storyboard.json").write_text(json.dumps(self.board), encoding="utf-8")
        self.assertIn("不正なシーン ID", self.node("render.mjs", "--validate").stderr)


if __name__ == "__main__":
    unittest.main()
