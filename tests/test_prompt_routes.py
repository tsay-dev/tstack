import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SKILLS = ROOT / "skills"
PLAYBOOKS = SKILLS / "dev-mode/playbooks"


class PromptRoutes(unittest.TestCase):
    def test_local_links_and_section_targets(self):
        for source in SKILLS.rglob("*.md"):
            for link in re.findall(r"\]\(([^)]+)\)", source.read_text(encoding="utf-8")):
                if "://" in link:
                    continue
                with self.subTest(source=source, link=link):
                    name, _, section = link.partition("#")
                    target = source.parent / name if name else source
                    self.assertTrue(target.is_file())
                    if section:
                        headings = re.findall(r"^#+ (.+)$", target.read_text(encoding="utf-8"), re.M)
                        self.assertIn(section, [h.lower().replace(" ", "-") for h in headings])

    def test_quality_checks_are_reachable(self):
        for name in ("authoring-a-playbook", "authoring-a-skill", "tstack-reflect", "opening-a-pr"):
            with self.subTest(name=name):
                source = (PLAYBOOKS / f"{name}.md").read_text(encoding="utf-8")
                self.assertIn("](prompt-quality.md)", source)

    def test_skill_invocation_policy(self):
        for skill in SKILLS.glob("*/SKILL.md"):
            with self.subTest(skill=skill):
                header = skill.read_text(encoding="utf-8").split("---\n", 2)[1].splitlines()
                self.assertIn(f"name: {skill.parent.name}", header)
                self.assertIn("disable-model-invocation: true", header)
                policy = skill.parent / "agents/openai.yaml"
                self.assertIn("  allow_implicit_invocation: false", policy.read_text().splitlines())
