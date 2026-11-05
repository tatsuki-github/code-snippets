// code-snippets の MCP サーバー（stdio）から、この案件で使うスニペットを取得して配置する。
// 開発 AI が行う手順（search_snippets → get_integration_bundle → get_snippet_file）と同じ流れ。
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
  ['認証 API（登録・ログイン', 'src/lib'], ['CRUD API 一式', 'src/lib'], ['API ミドルウェア集', 'src/lib'], ['Node.js で fetch ハンドラー', 'src/lib'],
  ['CSV の読み書き', 'src/lib'], ['静的ファイル配信', 'src/lib'], ['消費税・インボイス計算', 'src/lib'], ['日本の祝日判定', 'src/lib'], ['環境変数の検証', 'src/lib'], ['API テストキット', 'src/lib'],
  ['ユーザー・ロール・権限・セッションのスキーマ', 'db'], ['請求・サブスクリプションのスキーマ', 'db'],
  ['データテーブル（並び替え', 'web/src/lib'], ['認証状態の Context', 'web/src/lib'], ['管理画面レイアウト', 'web/src/lib'], ['useForm（フォーム', 'web/src/lib'], ['useQuery / useMutation', 'web/src/lib'],
];

const client = new Client({ name: 'invoice-admin-setup', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: 'node', args: [join(repo, 'dist-mcp/index.mjs')] }));
const call = async (name, args) => {
  const r = await client.callTool({ name, arguments: args });
  return r.content.map((c) => c.text).join('');
};

const found = [];
for (const [query, dest] of NEEDS) {
  const hits = JSON.parse(await call('search_snippets', { query, limit: 5 }));
  const hit = hits.find((h) => h.title.startsWith(query)) ?? hits[0];
  if (!hit) throw new Error(`見つかりません: ${query}`);
  found.push({ ...hit, dest });
}

// 導入バンドル: 依存競合・導入手順・利用記録の雛形を確認する（結果は無視せず、conflicts があれば止める）
for (const [target, items] of [[{ runtime: 'node', framework: 'express' }, found.filter((f) => f.dest !== 'web/src/lib').slice(0, 10)], [{ runtime: 'browser', framework: 'vite', packages: { react: '18.3.1', tailwindcss: '3.4.19' } }, found.filter((f) => f.dest === 'web/src/lib')]]) {
  const bundle = JSON.parse(await call('get_integration_bundle', { ids: items.map((f) => f.id), target }));
  if (bundle.conflicts?.length) throw new Error(`依存の競合: ${JSON.stringify(bundle.conflicts)}`);
}

const usage = [];
for (const f of found) {
  const info = JSON.parse(await call('get_snippet', { id: f.id }));
  for (const file of info.files.filter((x) => x.role === 'implementation')) {
    const res = JSON.parse(await call('get_snippet_file', { id: f.id, filename: file.name }));
    const dir = join(project, file.name.endsWith('.sql') ? 'db' : f.dest);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, file.name), res.code);
    usage.push({ id: f.id, revision: res.revision, fingerprint: res.fingerprint, placements: [join(dir.replace(project + '/', ''), file.name)] });
  }
  console.log(`取得: ${f.title}`);
}
writeFileSync(join(project, 'snippet-usage.json'), JSON.stringify({ schemaVersion: 1, snippets: usage }, null, 2) + '\n'); // 利用記録（どの版を使ったか）
await client.close();
