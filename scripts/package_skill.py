"""Package dev-mode for Codex, Claude chat, Claude Code or Claude Cowork."""

import argparse
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def build(output, target):
    skills = Path(__file__).resolve().parents[1] / "skills"
    mode = skills / "dev-mode"
    files = {"dev-mode/NOTICE": (skills / "NOTICE").read_bytes()}
    entry = (mode / "SKILL.md").read_text(encoding="utf-8")
    if target in ("claude", "codex"):
        entry = entry.replace("disable-model-invocation: true\n", "", 1)
    if target == "codex":
        files["dev-mode/agents/openai.yaml"] = (mode / "agents/openai.yaml").read_bytes()
    if target in ("codex", "claude-code"):
        worker = "tstack-worker.toml" if target == "codex" else "tstack-worker.md"
        files[f"dev-mode/agents/{worker}"] = (skills.parent / "agents" / worker).read_bytes()

    for name in sorted(set(re.findall(r"\]\(\.\./([a-z0-9-]+)/SKILL\.md\)", entry))):
        source = skills / name
        guide = f"references/{name}/guide.md"
        _, _, body = (source / "SKILL.md").read_text(encoding="utf-8").split("---\n", 2)
        files[f"dev-mode/{guide}"] = body.lstrip().encode("utf-8")
        for path in [*source.glob("NOTICE"), *source.glob("references/**/*.md")]:
            files[f"dev-mode/references/{path.relative_to(skills).as_posix()}"] = path.read_bytes()
        entry = entry.replace(f"](../{name}/SKILL.md)", f"]({guide})")
    files["dev-mode/SKILL.md"] = entry.encode("utf-8")
    for path in mode.glob("playbooks/*.md"):
        files[f"dev-mode/playbooks/{path.name}"] = path.read_bytes()

    for name, content in files.items():
        for link in re.findall(r"\]\(([^)]+)\)", content.decode("utf-8")):
            if "://" in link or link.startswith("#"):
                continue
            destination = Path(name).parent / link.split("#")[0]
            if destination.as_posix() not in files:
                raise ValueError(f"Missing reference in {name}: {link}")

    if target == "cowork":
        files = {f"skills/{name}": content for name, content in files.items()}
        for path in (".claude-plugin/plugin.json", "agents/tstack-worker.md"):
            files[path] = (skills.parent / path).read_bytes()

    with ZipFile(output, "w") as archive:
        for name, content in sorted(files.items()):
            archive.writestr(ZipInfo(name), content, compress_type=ZIP_DEFLATED)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--target", choices=("claude-code", "claude", "codex", "cowork"), default="claude-code"
    )
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.output, args.target)


if __name__ == "__main__":
    main()
