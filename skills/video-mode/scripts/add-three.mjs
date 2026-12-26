import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadProject, parseArgs, run } from "./project.mjs";

const VERSION = "0.188.0";

const { root } = loadProject(parseArgs(process.argv.slice(2), {}).project);
const work = mkdtempSync(path.join(tmpdir(), "three-"));
try {
  const [{ filename }] = JSON.parse(run("npm", ["pack", `three@${VERSION}`, "--json", "--ignore-scripts", "--pack-destination", work]).stdout);
  run("tar", ["-xzf", path.join(work, filename), "-C", work]);
  const target = path.join(root, "vendor/three");
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const item of ["LICENSE", "package.json", "build", "examples/jsm"]) {
    cpSync(path.join(work, "package", item), path.join(target, item), { recursive: true });
  }
  writeFileSync(path.join(target, ".gitignore"), "*\n");
  console.log(`three ${VERSION}: ${target}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
