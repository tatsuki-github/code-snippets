// 依頼文を検索 API に投げ、領域ごとの上位 3 件を表示する（穴の測定用）。
// 使い方: npx tsx scripts/catalog/probe/run.ts [area]
import { readFile } from 'node:fs/promises';
import { CatalogService } from '../../../backend/src/catalog/service';

const reqs: { area: string; q: string }[] = JSON.parse(await readFile(new URL('./requests.json', import.meta.url), 'utf8'));
const only = process.argv[2];
const service = new CatalogService();
for (const { area, q } of reqs) {
  if (only && area !== only) continue;
  const r = await service.search(q, { limit: 3 });
  console.log(`[${area}] ${q}\n   ${r.map((x) => x.title.slice(0, 22)).join(' | ') || '(なし)'}`);
}
