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
  ["認証 API（登録・ログイン・本人情報・ロール確認）", 'src/lib'],
  ["API ミドルウェア集（リクエストID・CORS・レート制限・セキュリティヘッダー・Bearer 認証）", 'src/lib'],
  ["Node.js で fetch ハンドラーを動かすサーバー（グレースフルシャットダウン）", 'src/lib'],
  ["環境変数の検証と型付き設定", 'src/lib'],
  ["API テストキット（HTTP サーバー不要のテストクライアント）", 'src/lib'],
  ["入力検証（型推論つきスキーマ・422 エラー）", 'src/lib'],
  ["SQLite（node:sqlite）の接続・トランザクション・監査用操作者・Webhook 1回処理", 'src/lib'],
  ["SQLite 用の UserStore（認証 API とロール付与・テナント所属を同一トランザクションで）", 'src/lib'],
  ["ユーザー・ロール・権限・セッションのスキーマ（SQL）", 'db'],
  ["監査ログ（トリガーによる変更履歴・追記専用）", 'db'],
  ["見積書テンプレート（3点見積もり・バッファ・前提/対象外）", 'docs/templates'],
  ["納品前セキュリティチェックリスト", 'docs/templates'],
  ["プロジェクト README テンプレート", 'docs/templates'],
  ["日本の祝日判定・営業日計算", 'src/lib'],
  ["書類番号の採番（請求書・注文番号。欠番なし・月/年ごとの振り直し・JST）", 'src/lib'],
  ["状態遷移の定義と検証（承認・受注・請求のフロー）", 'src/lib'],
  ["日本のデジタルインボイス（Peppol の JP PINT・UBL 2.1）の作成・読み取り・規則の検査", 'src/lib'],
  ["安全な XML の読み取りと書き出し（DOCTYPE・ENTITY 拒否・サイズと深さの上限・名前空間・ローカル名でたどる）", 'src/lib'],
  ["改ざん検知つき追記型ログ（ハッシュチェーン・外部アンカー）", 'src/lib'],
  ["冪等性キーの SQLite 版（再起動をまたいで二重実行を防ぐ）", 'src/lib'],
  ["法人番号・インボイス登録番号の検証", 'src/lib'],
];

const client = new Client({ name: 'einvoice-gateway-setup', version: '1.0.0' });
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
