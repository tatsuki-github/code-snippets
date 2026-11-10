/**
 * 検証記録と依存の鮮度を点検する。
 *  - 検証記録がない / コード変更後に古くなった / 180日を超えた部品
 *  - 依存の対応範囲が、このリポジトリに入っている実バージョンを外れている部品
 * Usage: tsx scripts/catalog/freshness.ts [--strict]   --strict は問題があれば終了コード1
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import semver from "semver";
import { CatalogStore, projectRoot } from "../../backend/src/catalog/store";
import { freshness } from "../../backend/src/catalog/service";

const strict = process.argv.includes("--strict");
const snippets = await new CatalogStore(
  join(projectRoot, "data/snippets"),
).list();
const installed = async (name: string) =>
  readFile(
    join(projectRoot, "node_modules", name, "package.json"),
    "utf8",
  ).then(
    (text) => JSON.parse(text).version as string,
    () => null,
  );

const report = {
  unverified: [] as string[],
  stale: [] as string[],
  outdated: [] as string[],
  dependencyDrift: [] as string[],
};
const versions = new Map<string, string | null>();
for (const s of snippets) {
  const f = freshness(s);
  if (f.state === "unverified" && s.reuse.status === "ready")
    report.unverified.push(s.title);
  if (f.state === "stale") report.stale.push(s.title);
  if (f.outdated) report.outdated.push(`${s.title} (${f.ageDays}日前)`);
  for (const dep of s.reuse.dependencies) {
    if (dep.kind === "builtin" || dep.range === null) continue;
    if (!versions.has(dep.name))
      versions.set(dep.name, await installed(dep.name));
    const version = versions.get(dep.name);
    if (version && !semver.satisfies(version, dep.range))
      report.dependencyDrift.push(
        `${s.title}: ${dep.name} 要求${dep.range} / 導入中${version}`,
      );
  }
}
const counts = (label: string, items: string[]) => {
  console.log(`${label}: ${items.length}件`);
  for (const item of items.slice(0, 10)) console.log(`  - ${item}`);
  if (items.length > 10) console.log(`  ... 他${items.length - 10}件`);
};
counts("検証記録のない ready の部品", report.unverified);
counts("検証後にコードが変わった部品（再検証が必要）", report.stale);
counts("検証から180日を超えた部品", report.outdated);
counts("依存の対応範囲を外れている部品", report.dependencyDrift);
// 検証記録のない部品は既存の状態なので、厳格モードの対象は「古くなった・期限切れ・依存のずれ」に限る
const problems =
  report.stale.length + report.outdated.length + report.dependencyDrift.length;
if (strict && problems) process.exit(1);
