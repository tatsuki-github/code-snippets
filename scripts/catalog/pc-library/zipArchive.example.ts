import { readFile, writeFile } from 'node:fs/promises';
import { createZip, extractZip, readZip } from './zipArchive';

// 作成: 日本語のファイル名・フォルダ・更新日時・無圧縮（すでに圧縮済みのもの）。同じ入力なら同じバイト列
const zip = createZip(
  [
    { name: '報告書/', mtime: new Date('2026-01-31T00:00:00Z') },
    { name: '報告書/概要.txt', data: '日本語の本文', mtime: new Date('2026-01-31T12:34:56Z') },
    { name: '報告書/写真.jpg', data: await readFile('photo.jpg'), store: true },
  ],
  { comment: '月次レポート' },
);
await writeFile('report.zip', zip);

// 読み取り: 一覧と中身（CRC・サイズを確かめてから返す）
for (const e of readZip(zip)) console.log(e.isDirectory ? 'dir ' : 'file', e.name, e.size, e.mtime.toISOString());
console.log(new TextDecoder().decode(readZip(zip).find((e) => e.name.endsWith('概要.txt'))!.data()));

// 展開: 外へ出るパス・シンボリックリンク・上書き・巨大な展開（圧縮爆弾）は拒否する。受け取った ZIP は必ず extractZip で展開する
const result = await extractZip(await readFile('downloaded.zip'), './out', { maxTotalBytes: 200_000_000, maxRatio: 200 });
console.log(`${result.files.length} 件を展開、${result.skipped.length} 件を除外`, result.skipped);
