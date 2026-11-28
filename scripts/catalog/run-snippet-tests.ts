/**
 * 同梱テスト（role: test）を持つスニペットを、利用先と同じ形（実装と同じ階層）で展開して vitest で実行する。
 * 成功したスニペットには unit の検証記録を残す（--no-record で省略）。
 * Usage: tsx scripts/catalog/run-snippet-tests.ts [--no-record] [--only <id>[,<id>...]]
 * --only は直したスニペットだけを再検証する（全件の checkedAt を書き換えないため）。
 */
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { CatalogStore, projectRoot } from "../../backend/src/catalog/store";
import { fingerprint } from "../../backend/src/catalog/analyze";

const record = !process.argv.includes("--no-record");
const store = new CatalogStore(join(projectRoot, "data/snippets"));
// vitest で実行するテスト（*.test.ts）だけを対象にする。pytest のテストは run-databricks-tests.ts が実行する
const onlyArg = process.argv.indexOf("--only");
const only =
  onlyArg >= 0 ? new Set((process.argv[onlyArg + 1] ?? "").split(",")) : null;
const targets = (await store.list()).filter(
  (s) =>
    (!only || only.has(s.id)) &&
    s.files.some((f) => f.role === "test" && /\.test\.tsx?$/.test(f.name)),
);
if (!targets.length) throw Error("同梱テストを持つスニペットがありません");
if (only && targets.length !== only.size)
  throw Error(`--only の id に同梱テストのないもの・存在しないものがあります`);
const root = await mkdtemp(resolve(projectRoot, ".snippet-test-"));
try {
  const dirs = new Map<string, (typeof targets)[number]>();
  for (const [i, s] of targets.entries()) {
    const dir = join(root, String(i));
    await mkdir(dir);
    for (const f of s.files) await writeFile(join(dir, f.name), f.code);
    dirs.set(String(i), s);
  }
  await writeFile(
    join(root, "vitest.config.mjs"),
    "export default { test: { include: ['*/*.test.ts'], testTimeout: 60000, server: { deps: { inline: ['next-intl'] } } } };\n",
  );
  const outputFile = join(root, "result.json");
  const run = spawnSync(
    process.execPath,
    [
      join(projectRoot, "node_modules/vitest/vitest.mjs"),
      "run",
      "--root",
      root,
      "--config",
      join(root, "vitest.config.mjs"),
      "--reporter=json",
      `--outputFile=${outputFile}`,
    ],
    { cwd: projectRoot, encoding: "utf8" },
  );
  const result = JSON.parse(
    (await readFile(outputFile, "utf8").catch(() => "null")) ?? "null",
  ) as {
    testResults: { name: string; status: string; message?: string }[];
  } | null;
  if (!result)
    throw Error(`vitestの結果を取得できません\n${run.stdout}\n${run.stderr}`);
  const failed: string[] = [];
  const passedIds = new Set<string>();
  for (const file of result.testResults) {
    const index = file.name.slice(root.length + 1).split("/")[0]!;
    const s = dirs.get(index)!;
    if (file.status === "passed") passedIds.add(s.id);
    else failed.push(`${s.title}: ${file.message ?? file.status}`);
  }
  for (const s of targets)
    if (
      !passedIds.has(s.id) &&
      !failed.some((m) => m.startsWith(s.title + ":"))
    )
      failed.push(`${s.title}: テストが実行されませんでした`);
  if (failed.length)
    throw Error(`同梱テストが失敗しました\n${failed.join("\n")}`);
  if (record) {
    for (const s of targets) {
      await store.recordVerification(s.id, fingerprint(s), {
        kind: "unit",
        environment: `Node ${process.version}; vitest; 同梱テストを実装と同じ階層へ展開して実行`,
        command: "npm run catalog:test-snippets",
      });
    }
  }
  console.log(`同梱テスト ${targets.length} 件のスニペットが成功`);
} finally {
  await rm(root, { recursive: true, force: true });
}
