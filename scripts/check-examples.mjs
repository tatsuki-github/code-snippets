import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { exampleInventory, representatives } from "./example-selection.mjs";
const names = process.env.EXAMPLE_PROJECTS
  ? JSON.parse(process.env.EXAMPLE_PROJECTS)
  : representatives;
const available = new Set(exampleInventory());
if (
  !Array.isArray(names) ||
  names.some((name) => typeof name !== "string" || !available.has(name))
)
  throw new Error("Unknown example project");
for (const name of names) {
  const cwd = join(process.cwd(), "examples", name);
  const scripts = JSON.parse(
    readFileSync(join(cwd, "package.json"), "utf8"),
  ).scripts;
  for (const task of ["typecheck", "test", "build"])
    if (!scripts[task]) throw new Error(`${name}: missing ${task}`);
  console.log(`Checking example: ${name}`);
  const run = (args) =>
    execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", args, {
      cwd,
      stdio: "inherit",
      timeout: 300000,
    });
  run(["ci", "--no-audit", "--no-fund"]);
  if (scripts["prepare:check"]) run(["run", "prepare:check"]);
  for (const task of ["typecheck", "test", "build"]) run(["run", task]);
}
console.log(`Examples checked: ${names.length}`);
