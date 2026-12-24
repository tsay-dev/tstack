import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
MODE = ROOT / "skills/dev-mode"


class DistributionTests(unittest.TestCase):
    def test_grill_me_exposes_only_the_interview_entry_point(self):
        manifest = json.loads((ROOT / ".codex-plugin/plugin.json").read_text(encoding="utf-8"))
        paths = manifest["skills"]
        self.assertIn("./skills/dev-mode", paths)
        self.assertIn("./skills/grill-me", paths)
        self.assertNotIn("./skills/grilling", paths)

        entry = ROOT / "skills/grill-me"
        helper = ROOT / "skills/grilling"
        self.assertIn("](../grilling/SKILL.md)", (entry / "SKILL.md").read_text(encoding="utf-8"))
        self.assertIn("user-invocable: false", (helper / "SKILL.md").read_text(encoding="utf-8"))
        for skill in (entry, helper):
            with self.subTest(skill=skill.name):
                metadata = (skill / "SKILL.md").read_text(encoding="utf-8").split("---\n", 2)[1]
                self.assertIn(f"name: {skill.name}", metadata.splitlines())
                self.assertIn("disable-model-invocation: true", metadata.splitlines())
                policy = (skill / "agents/openai.yaml").read_text(encoding="utf-8")
                self.assertIn("allow_implicit_invocation: false", policy)

    def test_playbooks_are_reachable_from_dev_mode(self):
        routes = re.findall(r"\]\((playbooks/[^)]+\.md)\)", (MODE / "SKILL.md").read_text(encoding="utf-8"))
        self.assertCountEqual(routes, [f"playbooks/{p.name}" for p in (MODE / "playbooks").glob("*.md")])

    def test_parallel_work_sections_are_reachable(self):
        playbooks = MODE / "playbooks"
        entry = (MODE / "SKILL.md").read_text(encoding="utf-8")
        review = (playbooks / "review-and-verification.md").read_text(encoding="utf-8")
        parallel = (playbooks / "parallel-work.md").read_text(encoding="utf-8")
        self.assertIn("](review-and-verification.md#経路の洗い出し)", parallel)
        self.assertIn("## 経路の洗い出し", review.splitlines())
        measurement = "親が受け取る出力量の計測"
        self.assertIn(f"](playbooks/parallel-work.md#{measurement})", entry)
        for section in ("検証コマンドの委任", measurement):
            with self.subTest(section=section):
                self.assertIn(f"](parallel-work.md#{section})", review)
                self.assertIn(f"## {section}", parallel.splitlines())

    def test_plugin_versions_match(self):
        def version(plugin):
            path = ROOT / f".{plugin}-plugin/plugin.json"
            return json.loads(path.read_text(encoding="utf-8"))["version"]

        self.assertEqual(version("claude"), version("codex"))

    def test_packages(self):
        guide = "references/technical-writing/guide.md"
        source = (ROOT / "skills/technical-writing/SKILL.md").read_text(encoding="utf-8")
        guide_body = source.split("---\n", 2)[2].lstrip()
        workers = {
            "claude": None,
            "claude-code": "dev-mode/agents/tstack-worker.md",
            "codex": "dev-mode/agents/tstack-worker.toml",
            "cowork": "agents/tstack-worker.md",
        }
        for target, worker in workers.items():
            with self.subTest(target=target), tempfile.TemporaryDirectory() as tmp:
                output = Path(tmp) / "skill.zip"
                subprocess.run(
                    [sys.executable, str(ROOT / "scripts/package_skill.py"), "--target", target, str(output)],
                    check=True,
                )
                mode = "skills/dev-mode" if target == "cowork" else "dev-mode"
                with ZipFile(output) as archive:
                    names = archive.namelist()
                    self.assertEqual([p for p in names if p.endswith("/SKILL.md")], [f"{mode}/SKILL.md"])
                    self.assertIn(f"]({guide})", archive.read(f"{mode}/SKILL.md").decode("utf-8"))
                    self.assertEqual(archive.read(f"{mode}/{guide}").decode("utf-8"), guide_body)
                    for path in (MODE / "playbooks").glob("*.md"):
                        self.assertEqual(archive.read(f"{mode}/playbooks/{path.name}"), path.read_bytes())
                    self.assertEqual([p for p in names if "tstack-worker." in p], [worker] if worker else [])
                    if worker:
                        self.assertEqual(archive.read(worker), (ROOT / "agents" / Path(worker).name).read_bytes())


if __name__ == "__main__":
    unittest.main()
