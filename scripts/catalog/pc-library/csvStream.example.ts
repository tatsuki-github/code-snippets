import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { aggregateRows, parseCsvStream, readCsvFile, serializeCsv } from './csvStream';

// 1) 巨大な CSV を 1 行ずつ処理する（メモリは 1 行ぶん）。Excel の日本語 CSV は encoding: 'shift_jis'
let n = 0;
for await (const { row, line } of readCsvFile('sales.csv', { header: true, encoding: 'shift_jis', ragged: 'pad' })) {
  const r = row as Record<string, string>;
  if (Number(r['金額']) < 0) console.warn(`${line} 行目: 金額がマイナス`, r);
  n++;
}
console.log(`${n} 行`);

// 2) 1 回の走査でグループごとに集計（店舗ごとの件数・合計・平均）
const byStore = await aggregateRows(readCsvFile('sales.csv', { header: true, encoding: 'shift_jis' }) as never, { by: ['店舗'], numbers: ['金額'] });
console.table(byStore.map((g) => ({ 店舗: g.key['店舗'], 件数: g.count, 合計: g.stats['金額']!.sum, 平均: Math.round(g.stats['金額']!.avg) })));

// 3) 絞り込んで別の CSV に書き出す（読みながら書く。Excel で文字化けしない BOM つき・数式の実行を防ぐ）
async function* filtered() {
  for await (const { row } of readCsvFile('sales.csv', { header: true, encoding: 'shift_jis' })) if ((row as Record<string, string>)['店舗'] === '東京') yield row as Record<string, string>;
}
await pipeline(Readable.from(serializeCsv(filtered(), { bom: true })), createWriteStream('tokyo.csv'));
