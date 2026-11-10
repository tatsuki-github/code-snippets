import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import {
  exampleInventory,
  selectExamples,
  exampleMatrix,
} from "./example-selection.mjs";
const all = process.argv.includes("--all");
const base = process.env.EXAMPLES_BASE;
if (!all && !base)
  throw new Error("EXAMPLES_BASE is required unless --all is specified");
const paths = all
  ? []
  : execFileSync("git", ["diff", "--name-only", `${base}...HEAD`], {
      encoding: "utf8",
    })
      .trim()
      .split("\n");
const names = all ? exampleInventory() : selectExamples(paths);
const matrix = exampleMatrix(names);
console.log(JSON.stringify(matrix));
if (process.env.GITHUB_OUTPUT)
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `matrix=${JSON.stringify(matrix)}\nhas-projects=${names.length > 0}\n`,
  );
