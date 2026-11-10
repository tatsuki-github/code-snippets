/**
 * SNIPPETS_MISS_LOG（--miss-log）に溜まった、見つからなかった・部分一致だけだった依頼文を集計する。
 * Usage: tsx scripts/catalog/misses.ts <log.jsonl> [--top 20]
 */
import { readFile } from "node:fs/promises";

const file = process.argv[2];
if (!file || file.startsWith("--"))
  throw Error("使い方: tsx scripts/catalog/misses.ts <log.jsonl> [--top 20]");
const topIndex = process.argv.indexOf("--top");
const top = topIndex === -1 ? 20 : Number(process.argv[topIndex + 1]);
const rows = (await readFile(file, "utf8"))
  .split("\n")
  .filter(Boolean)
  .flatMap((line) => {
    try {
      return [
        JSON.parse(line) as { query: string; mode: string; results: number },
      ];
    } catch {
      return [];
    }
  });
const groups = new Map<
  string,
  { query: string; count: number; none: number }
>();
for (const row of rows) {
  const key = row.query
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const group = groups.get(key) ?? { query: row.query, count: 0, none: 0 };
  group.count++;
  if (row.mode === "none") group.none++;
  groups.set(key, group);
}
console.log(`記録 ${rows.length}件 / 依頼文 ${groups.size}種類`);
for (const g of [...groups.values()]
  .sort((a, b) => b.count - a.count || a.query.localeCompare(b.query))
  .slice(0, top)) {
  console.log(
    `${String(g.count).padStart(3)}回 ${g.none === g.count ? "0件" : "部分一致"}  ${g.query}`,
  );
}
