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
  ['認証 API（登録・ログイン', 'src/lib'], ['CRUD API 一式', 'src/lib'], ['API ミドルウェア集', 'src/lib'], ['Node.js で fetch ハンドラー', 'src/lib'],
  ['CSV の読み書き', 'src/lib'], ['静的ファイル配信', 'src/lib'], ['環境変数の検証', 'src/lib'], ['API テストキット', 'src/lib'],
  ['Webhook 署名検証', 'src/lib'], ['冪等性キーによる二重実行防止', 'src/lib'], ['インメモリジョブキュー', 'src/lib'], ['Stripe API クライアント', 'src/lib'],
  ['LINE Bot', 'src/lib'], ['メール送信の安全な土台', 'src/lib'], ['電話番号の正規化', 'src/lib'], ['全角・半角・かな変換', 'src/lib'],
  ['二要素認証 TOTP', 'src/lib'], ['日本の祝日判定', 'src/lib'], ['監査ログ用のオブジェクト差分', 'src/lib'], ['金額の整数演算', 'src/lib'], ['消費税・インボイス計算', 'src/lib'],
  ['Cookie のパースと生成', 'src/lib'], ['cron 式のパース', 'src/lib'], ['一覧 API の並び替え', 'src/lib'],
  ['SQLite（node:sqlite）の接続', 'src/lib'], ['SQLite 用の汎用 Repository', 'src/lib'], ['予約枠の計算', 'src/lib'],
  ['ユーザー・ロール・権限・セッションのスキーマ', 'db'], ['楽観ロック', 'db'], ['監査ログ（トリガー', 'db'],
  ['データテーブル（並び替え', 'web/src/lib'], ['認証状態の Context', 'web/src/lib'], ['管理画面レイアウト', 'web/src/lib'], ['useForm（フォーム', 'web/src/lib'], ['useQuery / useMutation', 'web/src/lib'],
  ['見積書テンプレート', 'docs/templates'], ['要件ヒアリングシート', 'docs/templates'], ['納品チェックリスト', 'docs/templates'], ['納品前セキュリティチェックリスト', 'docs/templates'], ['プロジェクト README テンプレート', 'docs/templates'],
  ['GitHub Actions: Node.js の CI', 'ci'], ['Playwright E2E', 'e2e'],
];

const client = new Client({ name: 'salon-booking-setup', version: '1.0.0' });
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
