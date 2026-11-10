// code-snippets の MCP サーバー（stdio）から、この案件で使うスニペットを取得して配置する。
// 事前準備: リポジトリ直下で `npm ci && npm run build`（dist-mcp/index.mjs を生成）。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(here, '..');
const repo = resolve(project, '../..');
const { Client } = await import(join(repo, 'node_modules/@modelcontextprotocol/client/dist/index.mjs'));
const { StdioClientTransport } = await import(join(repo, 'node_modules/@modelcontextprotocol/client/dist/stdio.mjs'));

// [タイトル（IDを省略する場合はタイトルの先頭も可）, 配置先, スニペットID（任意）]
const NEEDS = [
  ['認証 API（登録・ログイン','src/lib'],
  ['API ミドルウェア集','src/lib'],
  ['Node.js で fetch ハンドラー','src/lib'],
  ['環境変数の検証','src/lib'],
  ['API テストキット','src/lib'],
  ['入力検証（型推論つきスキーマ','src/lib'],
  ['SQLite（node:sqlite）の接続','src/lib'],
  ['SQLite 用の UserStore','src/lib'],
  ['ユーザー・ロール・権限・セッションのスキーマ','db'],
  ['監査ログ（トリガー','db'],
  ['見積書テンプレート','docs/templates'],
  ['納品前セキュリティチェックリスト','docs/templates'],
  ['プロジェクト README テンプレート','docs/templates'],
  ['期間の比較と集計','src/lib'],
  ['日本の祝日判定・営業日計算','src/lib'],
  ['CSV の読み書き（RFC 4180','src/lib'],
];

const client = new Client({ name: 'daily-reports-setup', version: '1.0.0' });
async function call(name, args) {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) throw new Error(`MCP 取得失敗: ${name}`);
  return JSON.parse(result.content.map((item) => item.text).join(''));
}

const files = new Map();
const usage = [];
const messages = [];
try {
  await client.connect(new StdioClientTransport({ command: 'node', args: [join(repo, 'dist-mcp/index.mjs')] }));
  for (const [query, dest, snippetId] of NEEDS) {
    let id = snippetId;
    let title = query;
    if (!id) {
      const hits = await call('search_snippets', { query, limit: 5 });
      const exact = hits.filter((hit) => hit.title === query);
      const matches = exact.length ? exact : hits.filter((hit) => hit.title.startsWith(query));
      if (matches.length !== 1) throw new Error(`スニペットを特定できません: ${query}`);
      ({ id, title } = matches[0]);
    }
    const info = await call('get_snippet', { id });
    if (info.id !== id || info.title !== title) throw new Error(`スニペットのIDとタイトルが一致しません: ${title}`);
    const impl = info.files.filter((file) => file.role === 'implementation');
    if (!impl.length) throw new Error(`実装ファイルがありません: ${info.title}`);
    for (const file of impl) {
      if (!file.name || /[/\\]/.test(file.name) || file.name === '.' || file.name === '..') {
        throw new Error(`無効な実装ファイル名: ${info.title}`);
      }
      const res = await call('get_snippet_file', { id, filename: file.name });
      if (res.revision !== info.revision || res.fingerprint !== info.fingerprint || typeof res.code !== 'string') {
        throw new Error(`取得中にスニペットが変更されました: ${info.title}`);
      }
      const sql = file.name.endsWith('.sql');
      const path = join(project, sql ? 'db' : dest, file.name);
      // SQL の例ブロックは案件では不要。
      const code = sql ? res.code.replace(/^-- >>> EXAMPLE-BEGIN.*\n[\s\S]*?^-- <<< EXAMPLE-END\n/gm, '') : res.code;
      if (files.has(path) && files.get(path) !== code) throw new Error(`配置先が競合しています: ${relative(project, path)}`);
      files.set(path, code);
      usage.push({ id, revision: res.revision, fingerprint: res.fingerprint, placements: [relative(project, path)] });
    }
    messages.push(`取得: ${info.title} -> ${impl.map((file) => file.name).join(', ')}`);
  }
} finally {
  await client.close();
}

// 取得・改版・衝突を検査し終えてから配置する。
for (const [path, code] of files) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, code);
}
writeFileSync(join(project, 'snippet-usage.json'), JSON.stringify({ schemaVersion: 1, snippets: usage }, null, 2) + '\n');
messages.forEach((message) => console.log(message));
