import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const dir = 'data/snippets';
const rows: string[] = [];
for (const f of (await readdir(dir)).filter((x) => x.endsWith('.json')).sort()) {
  const s = JSON.parse(await readFile(join(dir, f), 'utf8'));
  if (!(s.tags || []).includes('scanned')) continue;
  const path = typeof s.source?.path === 'string' ? s.source.path : '';
  rows.push(`| [${s.title}](../data/snippets/${s.id}.json) | ${path} |`);
}

const header = `# スキャン抽出した再利用パーツ

\`Documents/t-tsuchiyama\` 配下から自己完結・高スコアのユーティリティを追加登録したものです（タグ \`scanned\`）。
相対 import やアプリ固有配線の強いファイルは除外しています。

| パーツ | 元ファイル |
| --- | --- |
`;

await writeFile('docs/scanned-snippets.md', header + rows.join('\n') + '\n');
console.log(`wrote docs/scanned-snippets.md (${rows.length} rows)`);
