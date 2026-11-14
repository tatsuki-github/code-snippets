import { humanSize, scanAll, summarize } from './fsScan';

// 1 年以上触っていない 100MB 以上のファイルを、node_modules と .git を除いて探す（一覧を作るだけで、何も変更しない）
const big = await scanAll(process.argv[2] ?? '.', {
  exclude: ['node_modules', '.git'],
  minSize: 100 * 1024 * 1024,
  modifiedBefore: new Date(Date.now() - 365 * 86_400_000),
  onError: (path, e) => console.warn(`読めませんでした: ${path} (${e.message})`),
});
for (const f of big) console.log(humanSize(f.size).padStart(9), f.path);

// 拡張子別・大きい順の集計
const s = summarize(await scanAll('.', { exclude: ['node_modules', '.git'] }));
console.log(`${s.files} 件 / ${humanSize(s.bytes)}`, s.byExtension);
