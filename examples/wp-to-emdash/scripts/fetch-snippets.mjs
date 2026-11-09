// code-snippets の MCP サーバー（stdio）から、この案件で使うスニペットを取得して配置する。
// 事前準備: リポジトリ直下で `npm ci && npm run build`（dist-mcp/index.mjs を生成）。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(here, '..');
const repo = resolve(project, '../..');
const { Client } = await import(join(repo, 'node_modules/@modelcontextprotocol/client/dist/index.mjs'));
const { StdioClientTransport } = await import(join(repo, 'node_modules/@modelcontextprotocol/client/dist/stdio.mjs'));

// [検索語（タイトルの先頭）, 配置先]
const NEEDS = [
  ["WordPress の WXR（エクスポート XML）の読み取り（投稿・固定ページ・添付・用語・コメント・PHP のシリアライズ値のカスタムフィールド）", 'src/lib'],
  ["WordPress 移行前の監査（ショートコード・ページビルダー・動的ブロック・カスタムフィールド・スラッグ・メディア・内部リンクと、移行先で落ちる点の一覧）", 'src/lib'],
  ["WordPress 移行の旧 URL のリダイレクト（投稿・固定ページ・アーカイブ・添付・日本語パスの %エンコード・検査と出力・404 からの救済）", 'src/lib'],
  ["WordPress 本文の移行前処理（ショートコードの展開・本文内の旧サイト内部リンクの新パスへの書き換え。HTML / Portable Text）", 'src/lib'],
  ["WordPress のスラッグの整形（%エンコードされた日本語スラッグのデコード・NFC・不正な文字・空・コレクション内の重複）", 'src/lib'],
  ["WordPress から EmDash への取り込み後の補完（カスタムフィールド・SEO・公開日・分類・byline を content_update の形で組み立てる）", 'src/lib'],
  ["移行元と移行先の突き合わせ（コレクション + スラッグの照合・足りない/余分・状態と日付の違い・重複。WordPress → EmDash のステータス対応）", 'src/lib'],
  ["CSV の読み書き（RFC 4180・Excel/Shift_JIS 対応）", 'src/lib'],
];

const client = new Client({ name: 'wp-to-emdash-setup', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: 'node', args: [join(repo, 'dist-mcp/index.mjs')] }));
const call = async (name, args) => (await client.callTool({ name, arguments: args })).content.map((c) => c.text).join('');

const found = [];
const missing = [];
for (const [query, dest] of NEEDS) {
  const hits = JSON.parse(await call('search_snippets', { query, limit: 5 }));
  const hit = hits.find((h) => h.title.startsWith(query)) ?? hits[0];
  if (!hit) { missing.push(query); continue; }
  found.push({ ...hit, dest, query });
}
if (missing.length) console.warn('見つからない:', missing.join(' / '));

const usage = [];
for (const f of found) {
  const info = JSON.parse(await call('get_snippet', { id: f.id }));
  const impl = info.files.filter((x) => x.role === 'implementation');
  for (const file of impl) {
    const res = JSON.parse(await call('get_snippet_file', { id: f.id, filename: file.name }));
    const dir = join(project, file.name.endsWith('.sql') ? 'db' : f.dest);
    mkdirSync(dir, { recursive: true });
    // SQL の「例」ブロック（EXAMPLE-BEGIN〜EXAMPLE-END）は案件では不要なので取り除く
    const code = file.name.endsWith('.sql') ? res.code.replace(/^-- >>> EXAMPLE-BEGIN.*\n[\s\S]*?^-- <<< EXAMPLE-END\n/gm, '') : res.code;
    writeFileSync(join(dir, file.name), code);
    usage.push({ id: f.id, revision: res.revision, fingerprint: res.fingerprint, placements: [join(dir.replace(project + '/', ''), file.name)] });
  }
  console.log(`取得: ${f.title} -> ${impl.map((x) => x.name).join(', ')} [match: ${f.title.startsWith(f.query) ? 'exact' : 'FALLBACK'}]`);
}
writeFileSync(join(project, 'snippet-usage.json'), JSON.stringify({ schemaVersion: 1, snippets: usage }, null, 2) + '\n');
await client.close();
