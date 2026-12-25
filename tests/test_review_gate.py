import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

GATE = Path(__file__).resolve().parents[1] / "hooks" / "review_gate.py"


class ReviewGateTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.repo = self.directory.name
        self.git("init", "-q")
        self.git("config", "user.email", "test@example.com")
        self.git("config", "user.name", "test")
        self.base = self.commit("app.js", "1\n")

    def tearDown(self):
        self.directory.cleanup()

    def git(self, *args):
        return subprocess.run(
            ["git", "-C", self.repo, *args], capture_output=True, text=True, check=True
        ).stdout.strip()

    def commit(self, name, content):
        Path(self.repo, name).write_text(content, encoding="utf-8")
        self.git("add", name)
        self.git("commit", "-q", "-m", name)
        return self.git("rev-parse", "HEAD")

    def run_gate(self, mode, session="s1", **event):
        event = {"cwd": self.repo, "session_id": session, **event}
        done = subprocess.run(
            [sys.executable, str(GATE), mode], input=json.dumps(event), capture_output=True, text=True
        )
        self.assertEqual(done.returncode, 0)
        return json.loads(done.stdout) if done.stdout else None

    def review(self, prompt, **event):
        self.run_gate("record", tool_name="Agent", tool_input={"prompt": prompt}, **event)

    def test_passes_when_no_review_was_delegated(self):
        Path(self.repo, "app.js").write_text("2\n", encoding="utf-8")
        self.assertIsNone(self.run_gate("check"))

    def test_passes_when_nothing_changed_after_review(self):
        self.review(f"コミット {self.base} を独立にレビューしてください")
        self.assertIsNone(self.run_gate("check"))

    def test_blocks_once_when_a_file_changed_after_review(self):
        self.review(f"コミット {self.base[:8]} を独立にレビューしてください")
        Path(self.repo, "app.js").write_text("2\n", encoding="utf-8")
        blocked = self.run_gate("check")
        self.assertEqual(blocked["decision"], "block")
        self.assertIn("app.js", blocked["reason"])
        self.assertIsNone(self.run_gate("check"))

    def test_blocks_again_when_the_state_changes_further(self):
        self.review(f"review commit {self.base}")
        self.commit("app.js", "2\n")
        self.assertEqual(self.run_gate("check")["decision"], "block")
        Path(self.repo, "new.js").write_text("3\n", encoding="utf-8")
        self.assertIn("new.js", self.run_gate("check")["reason"])

    def test_passes_after_the_new_commit_is_reviewed(self):
        self.review(f"review commit {self.base}")
        fixed = self.commit("app.js", "2\n")
        self.assertEqual(self.run_gate("check")["decision"], "block")
        self.review(f"比較元 {self.base}、対象 {fixed} の差分を再レビューしてください")
        self.assertIsNone(self.run_gate("check"))

    def test_passes_after_the_new_commit_is_sent_to_an_existing_reviewer(self):
        self.review(f"review commit {self.base}")
        fixed = self.commit("app.js", "2\n")
        self.run_gate(
            "record",
            tool_name="SendMessage",
            tool_input={"to": "a1", "message": f"比較元 {self.base}、対象 {fixed} の差分を再レビューしてください"},
        )
        self.assertIsNone(self.run_gate("check"))

    def test_ignores_messages_that_are_not_reviews(self):
        self.review(f"review commit {self.base}")
        fixed = self.commit("app.js", "2\n")
        self.run_gate(
            "record", tool_name="SendMessage", tool_input={"to": "a1", "message": f"{fixed} の上に続きを実装してください"}
        )
        self.assertEqual(self.run_gate("check")["decision"], "block")

    def test_waits_while_a_delegate_is_running_then_blocks(self):
        self.review(f"review commit {self.base}")
        Path(self.repo, "app.js").write_text("2\n", encoding="utf-8")
        running = [{"id": "a1", "type": "subagent", "status": "running"}]
        self.assertIsNone(self.run_gate("check", background_tasks=running))
        self.assertEqual(self.run_gate("check", background_tasks=[])["decision"], "block")

    def test_blocks_while_only_a_shell_task_is_running(self):
        self.review(f"review commit {self.base}")
        Path(self.repo, "app.js").write_text("2\n", encoding="utf-8")
        server = [{"id": "b1", "type": "shell", "status": "running"}]
        self.assertEqual(self.run_gate("check", background_tasks=server)["decision"], "block")

    def test_hook_configuration_records_both_kinds_of_delegation(self):
        config = json.loads(GATE.with_name("hooks.json").read_text(encoding="utf-8"))
        matcher = config["hooks"]["PostToolUse"][0]["matcher"].split("|")
        self.assertLessEqual({"Agent", "SendMessage"}, set(matcher))

    def test_ignores_delegations_that_are_not_reviews(self):
        self.review(f"{self.base} を基準に機能を実装してください")
        Path(self.repo, "app.js").write_text("2\n", encoding="utf-8")
        self.assertIsNone(self.run_gate("check"))

    def test_ignores_delegations_made_inside_a_subagent(self):
        self.review(f"review commit {self.base}", agent_id="a1")
        Path(self.repo, "app.js").write_text("2\n", encoding="utf-8")
        self.assertIsNone(self.run_gate("check"))

    def test_does_not_affect_other_sessions(self):
        self.review(f"review commit {self.base}")
        Path(self.repo, "app.js").write_text("2\n", encoding="utf-8")
        self.assertIsNone(self.run_gate("check", session="s2"))

    def test_passes_outside_a_git_repository(self):
        with tempfile.TemporaryDirectory() as plain:
            done = subprocess.run(
                [sys.executable, str(GATE), "check"],
                input=json.dumps({"cwd": plain, "session_id": "s1"}),
                capture_output=True,
                text=True,
            )
        self.assertEqual((done.returncode, done.stdout), (0, ""))

    def test_state_file_is_not_shown_as_a_change(self):
        self.review(f"review commit {self.base}")
        self.assertEqual(self.git("status", "--short"), "")


if __name__ == "__main__":
    unittest.main()
