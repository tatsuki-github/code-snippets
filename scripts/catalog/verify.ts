import { execFileSync } from "node:child_process";
import { CatalogStore, projectRoot } from "../../backend/src/catalog/store";
import { analyzeFiles, fingerprint } from "../../backend/src/catalog/analyze";
// --only <id>[,<id>...] で、追加・修正した部品だけ検証記録を更新する（全件の checkedAt を書き換えないため）
const onlyArg = process.argv.indexOf("--only");
const only =
  onlyArg >= 0 ? new Set((process.argv[onlyArg + 1] ?? "").split(",")) : null;
const store = new CatalogStore();
const snippets = (await store.list()).filter((s) => !only || only.has(s.id));
if (only && snippets.length !== only.size)
  throw Error("--only に存在しない id があります");
// Refresh inferred API declarations before checking, never infer supported version ranges.
for (const s of snippets) {
  const exports = analyzeFiles(s.files).exports;
  if (JSON.stringify(exports) !== JSON.stringify(s.reuse.exports)) {
    s.reuse.exports = exports;
    s.revision++;
    s.updatedAt = new Date().toISOString();
    await store.write(s);
  }
}
execFileSync(process.execPath, ["scripts/check-snippets.mjs"], {
  cwd: projectRoot,
  stdio: "inherit",
});
for (const s of snippets)
  await store.recordVerification(s.id, fingerprint(s), {
    kind: "typecheck",
    environment: `Node ${process.version}; TypeScript 5.9; React 19.2 types; all implementation and example files`,
    command: "npm run check:snippets",
  });

console.log(
  "Typecheck evidence updated. Runtime/integration coverage remains separate.",
);
