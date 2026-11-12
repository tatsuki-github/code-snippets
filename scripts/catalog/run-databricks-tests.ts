/**
 * 同梱の pytest（role: test の test_*.py）を持つスニペットを、利用先と同じ形（1 つのフォルダーに実装とテスト）で展開して実行する。
 * 成功したスニペットには unit の検証記録を残す（--no-record で省略）。
 * Spark を使うテストには pyspark と delta-spark が必要（pip install pyspark delta-spark pytest pyyaml。Java 17 以上）。
 * Usage: tsx scripts/catalog/run-databricks-tests.ts [--no-record] [--pure-only]
 *   DATABRICKS_TEST_PYTHON: 使用する Python（既定は python3）
 *   --pure-only: Spark を使わないスニペットだけを実行する（記録はしない）
 */
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { CatalogStore, projectRoot } from "../../backend/src/catalog/store";
import { fingerprint } from "../../backend/src/catalog/analyze";

const pureOnly = process.argv.includes("--pure-only");
const record = !process.argv.includes("--no-record") && !pureOnly;
const python = process.env.DATABRICKS_TEST_PYTHON || "python3";
const probe = (code: string) =>
  spawnSync(python, ["-c", code], { encoding: "utf8" });
const version = (module: string) => {
  const r = probe(
    `import importlib.metadata as m; print(m.version(${JSON.stringify(module)}))`,
  );
  return r.status === 0 ? r.stdout.trim() : null;
};
if (probe("import pytest").status !== 0)
  throw Error(
    `${python} に pytest がありません（pip install pytest pyyaml pyspark delta-spark）`,
  );
const pyspark = version("pyspark");
const delta = version("delta-spark");
const pythonVersion = probe(
  "import sys; print('.'.join(map(str, sys.version_info[:3])))",
).stdout.trim();

const store = new CatalogStore(join(projectRoot, "data/snippets"));
const all = (await store.list()).filter((s) =>
  s.files.some((f) => f.role === "test" && /^test_.*\.py$/.test(f.name)),
);
if (!all.length) throw Error("pytest のテストを持つスニペットがありません");
const needsSpark = (s: (typeof all)[number]) =>
  s.files.some((f) => /^\s*(from|import) (pyspark|delta)\b/m.test(f.code));
const targets = pureOnly ? all.filter((s) => !needsSpark(s)) : all;
if (!pureOnly && (!pyspark || !delta) && all.some(needsSpark))
  throw Error(
    `${python} に pyspark / delta-spark がありません。インストールするか、--pure-only を付けてください`,
  );

const root = await mkdtemp(resolve(projectRoot, ".snippet-test-"));
const failed: string[] = [];
const passed: { snippet: (typeof all)[number]; summary: string }[] = [];
try {
  for (const [i, s] of targets.entries()) {
    const dir = join(root, String(i));
    await mkdir(dir);
    for (const f of s.files) await writeFile(join(dir, f.name), f.code);
    const run = spawnSync(
      python,
      ["-m", "pytest", "-q", "-p", "no:cacheprovider", "--rootdir", dir, dir],
      {
        cwd: dir,
        encoding: "utf8",
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    const summary =
      (run.stdout ?? "")
        .trim()
        .split("\n")
        .filter((l) => /\b(passed|failed|error|skipped)\b/.test(l))
        .pop() ?? "";
    const count = Number(/(\d+) passed/.exec(summary)?.[1] ?? 0);
    if (run.status !== 0 || count === 0)
      failed.push(
        `${s.title}\n${(run.stdout ?? "").split("\n").slice(-40).join("\n")}\n${(run.stderr ?? "").split("\n").slice(-10).join("\n")}`,
      );
    else passed.push({ snippet: s, summary: summary.replace(/ in [\d.]+s.*$/, "") });
    console.log(
      `${run.status === 0 && count > 0 ? "ok  " : "FAIL"} ${s.title.slice(0, 60)} — ${summary}`,
    );
  }
  if (failed.length)
    throw Error(`同梱の pytest が失敗しました\n${failed.join("\n\n")}`);
  if (record) {
    for (const { snippet, summary } of passed) {
      const spark = needsSpark(snippet);
      await store.recordVerification(snippet.id, fingerprint(snippet), {
        kind: "unit",
        environment: `Python ${pythonVersion}; pytest${spark ? `; PySpark ${pyspark}; delta-spark ${delta}（ローカル。Databricks 上では未実行）` : ""}; 同梱テストを実装と同じフォルダーへ展開して実行（${summary}）`,
        command: "npm run catalog:test-databricks",
      });
    }
  }
  console.log(
    `同梱の pytest ${passed.length} 件のスニペットが成功${pureOnly ? "（Spark を使わないものだけ）" : ""}`,
  );
} finally {
  await rm(root, { recursive: true, force: true });
}
