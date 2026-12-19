"""Build a single /dev-mode skill for Claude Code from the shared sources."""

import argparse
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def build(output):
    skills = Path(__file__).resolve().parents[1] / "skills"
    mode = skills / "dev-mode"
    files = {"dev-mode/NOTICE": (skills / "NOTICE").read_bytes()}
    entry = (mode / "SKILL.md").read_text(encoding="utf-8")
    for name in set(re.findall(r"\]\(\.\./([a-z0-9-]+)/SKILL\.md\)", entry)):
        source = skills / name
        for path in [source / "SKILL.md", *source.glob("NOTICE"), *source.glob("references/**/*.md")]:
            target = path.relative_to(skills).as_posix()
            files[f"dev-mode/references/{target}"] = path.read_bytes()
        entry = entry.replace(f"](../{name}/SKILL.md)", f"](references/{name}/SKILL.md)")
    files["dev-mode/SKILL.md"] = entry.encode("utf-8")
    for path in mode.glob("playbooks/*.md"):
        files[f"dev-mode/playbooks/{path.name}"] = path.read_bytes()

    for name, content in files.items():
        for link in re.findall(r"\]\(([^)]+)\)", content.decode("utf-8")):
            if "://" in link or link.startswith("#"):
                continue
            target = Path(name).parent / link.split("#")[0]
            if target.as_posix() not in files:
                raise ValueError(f"Missing reference in {name}: {link}")

    with ZipFile(output, "w") as archive:
        for name, content in sorted(files.items()):
            archive.writestr(ZipInfo(name), content, compress_type=ZIP_DEFLATED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output)
