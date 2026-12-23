import subprocess
import sys
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "scripts/score_reviews.py"


def score(*runs):
    return subprocess.run([sys.executable, SCRIPT, *runs], capture_output=True, text=True)


class ScoreReviewsTests(unittest.TestCase):
    def test_single_run(self):
        result = score("C,A,X1,X12")
        result.check_returncode()
        self.assertEqual(result.stdout.splitlines(), [
            "run 1 recall=2/3 fdp=2/4 missed=B",
            "variability=N/A",
        ])

    def test_empty_false_only_and_complete(self):
        result = score("-", "X1", "A,B,C")
        result.check_returncode()
        self.assertEqual(result.stdout.splitlines(), [
            "run 1 recall=0/3 fdp=N/A missed=A,B,C",
            "run 2 recall=0/3 fdp=1/1 missed=A,B,C",
            "run 3 recall=3/3 fdp=0/3 missed=-",
            "recall_range=0/3..3/3 inconsistent=A,B,C",
            "overall=3/9 always=- never=-",
        ])

    def test_equal_recall_can_hide_different_misses(self):
        result = score("A,B", "A,C,X1", "A,B")
        result.check_returncode()
        self.assertIn("recall_range=2/3..2/3 inconsistent=B,C", result.stdout)

    def test_reference_set_is_fixed_across_runs(self):
        result = score("--known", "A,B,D,E", "A,B,X1", "A,D", "A")
        result.check_returncode()
        self.assertEqual(result.stdout.splitlines()[-2:], [
            "recall_range=1/4..2/4 inconsistent=B,D",
            "overall=5/12 always=A never=E",
        ])

    def test_extra_true_findings_count_only_towards_report_total(self):
        result = score("A,T1,X1", "T1", "X1,T1,T2")
        result.check_returncode()
        self.assertEqual(result.stdout.splitlines()[:3], [
            "run 1 recall=1/3 fdp=1/3 missed=B,C",
            "run 2 recall=0/3 fdp=0/1 missed=A,B,C",
            "run 3 recall=0/3 fdp=1/3 missed=A,B,C",
        ])

    def test_rejects_invalid_runs_before_reporting(self):
        for runs in [(), ("",), ("A", "D"), ("A,",), ("-,B",), ("A,A",),
                     ("X1,X1",), ("X0",), ("X01",), ("X-1",), ("X",), ("T0",), ("T1,T1",),
                     ("--known", "A,A", "A"), ("--known", "A,X1", "A"),
                     ("--known", "A", "B"), ("--known", "-", "-")]:
            with self.subTest(runs=runs):
                result = score(*runs)
                self.assertEqual(result.returncode, 2)
                self.assertEqual(result.stdout, "")
                self.assertIn("error:", result.stderr)
