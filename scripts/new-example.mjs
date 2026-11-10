#!/usr/bin/env node
// 新しいダミー案件の雛形を examples/<name> に作る(認証・RBAC・監査ログ・テスト基盤つきの API 案件)。
// 使い方: node scripts/new-example.mjs <name> [--roles admin,operator] [--need "検索語(タイトルの先頭)[:配置先]"]... [--install] [--pii]
//   例: node scripts/new-example.mjs rest-orders --roles admin,staff --need "在庫の引当" --install
// --tool: CLI ツール向け（src/cli.ts を自分で書く）。その後: src/service.ts・src/app.ts のルート・db/app_schema.sql・test/ を書き、`npm run fetch:snippets` で部品を取得する。
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const args = process.argv.slice(2);
const name = args.shift();
if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) { console.error('使い方: node scripts/new-example.mjs <name> [--roles a,b] [--need "検索語[:配置先]"]... [--install] [--pii] [--tool]'); process.exit(1); }
let roles = ['admin', 'operator']; const needs = []; let install = false; let pii = false; let tool = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--roles') roles = args[++i].split(',');
  else if (args[i] === '--need') needs.push(args[++i]);
  else if (args[i] === '--install') install = true;
  else if (args[i] === '--tool') tool = true; // API ではなく CLI / 変換ツール: 認証・DB・サーバーの雛形を作らず、取得する部品も --need だけ
  else if (args[i] === '--pii') pii = true; // 暗号化する項目がある案件: PII_KEY(環境変数)・piiKey(AppConfig)・fieldCrypto を足す
}
const out = join(repo, 'examples', name);
if (existsSync(out)) { console.error(`${out} は既にあります`); process.exit(1); }

// 全案件で使う基本の部品(最後のロールが既定のロール)
const BASE = ['認証 API（登録・ログイン', 'API ミドルウェア集', 'Node.js で fetch ハンドラー', '環境変数の検証', 'API テストキット', '入力検証（型推論つきスキーマ', 'SQLite（node:sqlite）の接続', 'SQLite 用の UserStore', 'ユーザー・ロール・権限・セッションのスキーマ', '監査ログ（トリガー', '見積書テンプレート', '納品前セキュリティチェックリスト', 'プロジェクト README テンプレート', '日本の祝日判定・営業日計算'];
const dests = { 'ユーザー・ロール・権限・セッションのスキーマ': 'db', '監査ログ（トリガー': 'db', '見積書テンプレート': 'docs/templates', '納品前セキュリティチェックリスト': 'docs/templates', 'プロジェクト README テンプレート': 'docs/templates' };
if (pii) needs.push('個人情報の項目暗号化');
const extra = needs.map((need) => {
  const match = /^(.*):([\w./-]+)$/.exec(need ?? '');
  const query = match ? match[1] : need;
  const dest = match ? match[2] : 'src/lib';
  if (!query?.trim() || dest.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error('無効な --need です');
  }
  return [query, dest];
});
const list = [...(tool ? [] : BASE.map((q) => [q, dests[q] ?? 'src/lib'])), ...extra];

// カタログのタイトルを完全一致・前方一致・部分一致の順に探す。
const cat = JSON.parse(readFileSync(join(repo, 'ai/catalog.json'), 'utf8'));
const entries = cat.snippets ?? cat.items ?? cat;
let bad = false;
for (const row of list) {
  const [q] = row;
  const exact = entries.filter(({ title }) => title === q);
  const starts = entries.filter(({ title }) => title.startsWith(q));
  const hits = exact.length ? exact : starts.length ? starts : entries.filter(({ title }) => title.includes(q));
  if (hits.length === 1) {
    row[0] = hits[0].title;
    row[2] = hits[0].id;
  } else {
    bad = true;
    console.error(`${hits.length === 0 ? '見つかりません' : '複数あります'}: ${q}${hits.length ? '\n  ' + hits.slice(0, 5).map(({ title }) => title).join('\n  ') : ''}`);
  }
}
if (bad) process.exit(1);

const sub = (s) => s.replaceAll('__NAME__', name).replaceAll('__FIRST_ROLE__', roles[0])
  .replaceAll('__PII_CFG__', pii ? ' piiKey: string;' : '').replaceAll('__PII_SVC__', pii ? ', piiKey: cfg.piiKey' : '').replaceAll('__PII_ARG__', pii ? ', piiKey: config.PII_KEY' : '')
  .replaceAll('__PII_ENV__', pii ? "  PII_KEY: env.string({ required: true, secret: true }), // 32 バイトの鍵を base64 で(openssl rand -base64 32)\n" : '').replaceAll('__PII_BASE__', pii ? " piiKey: Buffer.alloc(32, 7).toString('base64')," : '').replaceAll('__ROLE_UNION__', roles.map((r) => `'${r}'`).join(' | ')).replaceAll('__DEFAULT_ROLE__', roles[roles.length - 1]).replaceAll('__ROLE_LIST__', roles.map((r) => `'${r}'`).join(', '));
const copy = (src, dst) => {
  mkdirSync(dst, { recursive: true });
  for (const f of readdirSync(src)) {
    const s = join(src, f), d = join(dst, f);
    if (statSync(s).isDirectory()) copy(s, d); else writeFileSync(d, sub(readFileSync(s, 'utf8')));
  }
};
if (tool) {
  // CLI ツール: 設定ファイルだけ複製し、build を src/cli.ts にする。サーバー・DB・認証は作らない
  for (const f of ['package.json', 'package-lock.json', 'tsconfig.json', 'vitest.config.ts']) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, f), sub(readFileSync(join(here, 'example-template', f), 'utf8'))); }
  const pj = JSON.parse(readFileSync(join(out, 'package.json'), 'utf8'));
  delete pj.scripts['dev:server']; pj.scripts.build = 'esbuild src/cli.ts --bundle --platform=node --format=esm --target=node22 --outfile=dist/cli.js --external:node:*'; pj.scripts.start = 'node dist/cli.js';
  writeFileSync(join(out, 'package.json'), JSON.stringify(pj, null, 2) + '\n');
  for (const d of ['src/lib', 'test', 'scripts', 'docs']) mkdirSync(join(out, d), { recursive: true });
} else {
  copy(join(here, 'example-template'), out);
  for (const d of ['db', 'docs/templates', 'src/lib', 'scripts']) mkdirSync(join(out, d), { recursive: true });
}

// 部品の取得スクリプト(daily-reports と同じ。NEEDS だけ案件ごと)
const fetchSrc = readFileSync(join(repo, 'examples/daily-reports/scripts/fetch-snippets.mjs'), 'utf8')
  .replace(/const NEEDS = \[[\s\S]*?\n\];/, `const NEEDS = [\n${list.map((row) => `  ${JSON.stringify(row)},`).join('\n')}\n];`)
  .replaceAll('daily-reports-setup', `${name}-setup`);
writeFileSync(join(out, 'scripts/fetch-snippets.mjs'), fetchSrc);
if (!tool) writeFileSync(join(out, 'db/app_schema.sql'), `-- ${name}。rbac_schema.sql、audit_log.sql を先に適用する。\n-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする\nINSERT INTO roles (name) VALUES ${roles.map((r) => `('${r}')`).join(', ')};\n`);
console.log(`作成: ${out}\nロール: ${roles.join(', ')}\n部品: ${list.length} 件`);
if (install) {
  execSync('npm ci --no-audit --no-fund', { cwd: out, stdio: 'inherit' });
  console.log('次: npm run fetch:snippets(リポジトリ直下で npm run build:mcp が済んでいること)');
}
