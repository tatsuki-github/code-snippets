import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  selectExamples,
  exampleInventory,
  exampleMatrix,
  representatives,
} from "../scripts/example-selection.mjs";
it("selects direct changes, representative consumers and usage-linked snippets", () => {
  expect(selectExamples(["README.md"])).toEqual([]);
  expect(selectExamples(["examples/salon-booking/src/server.ts"])).toEqual([
    "salon-booking",
  ]);
  expect(selectExamples(["shared/snippet.ts"])).toEqual(
    [...representatives].sort(),
  );
  const all = exampleInventory();
  expect(all).toEqual(expect.arrayContaining(representatives));
  const matrix = exampleMatrix(all);
  expect(matrix.include).toHaveLength(8);
  expect(
    matrix.include
      .flatMap((group: { projects: string[] }) => group.projects)
      .sort(),
  ).toEqual(all);
  expect(exampleMatrix([])).toEqual({ include: [] });
});

it("includes consumers identified by the changed snippet ID", () => {
  const usage = JSON.parse(
    readFileSync("examples/fasta-reference-qc/snippet-usage.json", "utf8"),
  );
  expect(
    selectExamples([`data/snippets/${usage.snippets[0].id}.json`]),
  ).toContain("fasta-reference-qc");
});
