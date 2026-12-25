"""独立レビューの後に入った変更を、終了前に検出する。

record: 親がレビューや検証を委任したとき、依頼文にあるコミット ID を覚える。既存の担当への再依頼も含む。
check:  親が応答を終えるとき、覚えたコミットと作業ツリーを比べ、違えば一度だけ止める。
        サブエージェントが動いている間は判定せず、すべて終えた後の終了時に判定する。

レビューを一度も委任していないセッションには何もしない。失敗したら止めずに通す。
"""

import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

REVIEW = re.compile(r"レビュー|検証|review|verif", re.IGNORECASE)
COMMIT = re.compile(r"\b[0-9a-f]{7,40}\b")
LISTED = 5


def git(cwd, *args):
    done = subprocess.run(["git", "-C", cwd, *args], capture_output=True, text=True)
    return done.stdout.strip() if done.returncode == 0 else None


def state_path(cwd):
    directory = git(cwd, "rev-parse", "--absolute-git-dir")
    return Path(directory) / "tstack-review-gate.json" if directory else None


def load(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def reviewed_commit(cwd, prompt):
    """依頼文が名指しするコミットのうち、履歴で最も新しいもの。"""
    found = []
    for word in COMMIT.findall(prompt):
        commit = git(cwd, "rev-parse", "--verify", "--quiet", word + "^{commit}")
        if commit and commit not in found:
            found.append(commit)
    for commit in found:
        others = [other for other in found if other != commit]
        if all(git(cwd, "merge-base", "--is-ancestor", other, commit) is not None for other in others):
            return commit
    return None


def record(event):
    if event.get("agent_id"):
        return
    tool_input = event.get("tool_input", {})
    prompt = str(tool_input.get("prompt") or tool_input.get("message") or "")
    cwd = event.get("cwd", ".")
    path = state_path(cwd)
    if not path or not REVIEW.search(prompt):
        return
    commit = reviewed_commit(cwd, prompt)
    if not commit:
        return
    state = load(path)
    state[event.get("session_id", "")] = {"reviewed": commit}
    path.write_text(json.dumps(state), encoding="utf-8")


def changes_since(cwd, commit):
    """コミットから作業ツリーまでに変わったファイルと、その状態の指紋。"""
    tracked = git(cwd, "diff", "--name-only", commit, "--")
    if tracked is None:
        return None, None
    untracked = git(cwd, "ls-files", "--others", "--exclude-standard") or ""
    names = sorted(set(filter(None, tracked.splitlines() + untracked.splitlines())))
    content = (git(cwd, "diff", commit, "--") or "") + "".join(
        name + (git(cwd, "hash-object", "--", name) or "") for name in untracked.splitlines()
    )
    return names, hashlib.sha1(content.encode("utf-8")).hexdigest()


def subagent_in_flight(event):
    return any(task.get("type") == "subagent" for task in event.get("background_tasks") or [])


def check(event):
    if subagent_in_flight(event):
        return
    cwd = event.get("cwd", ".")
    path = state_path(cwd)
    if not path:
        return
    state = load(path)
    session = state.get(event.get("session_id", ""))
    if not session:
        return
    names, fingerprint = changes_since(cwd, session["reviewed"])
    if not names or session.get("reported") == fingerprint:
        return
    session["reported"] = fingerprint
    path.write_text(json.dumps(state), encoding="utf-8")
    listed = "、".join(names[:LISTED]) + (f" ほか {len(names) - LISTED} 件" if len(names) > LISTED else "")
    reason = (
        f"独立レビューを受けた版（{session['reviewed'][:7]}）の後に、{len(names)} 件のファイルが変わっている: {listed}。"
        "この変更はレビューを受けていない。変更をコミットし、そのコミット ID を添えて、"
        "実装に関わっていない担当に前回のレビュー以降の差分を再レビューしてもらう。"
        "再レビューしない場合は、理由と残るリスクを未確認事項として報告に含める。"
    )
    print(json.dumps({"decision": "block", "reason": reason}, ensure_ascii=False))


def main():
    try:
        event = json.load(sys.stdin)
        {"record": record, "check": check}[sys.argv[1]](event)
    except Exception:  # フックの不具合で利用者の作業を止めない
        pass


if __name__ == "__main__":
    main()
