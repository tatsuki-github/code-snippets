#!/usr/bin/env node
// scripts/catalog/biz-library の使用例（*.example.ts）をすべて実行し、予期しない失敗を報告する。
// 外部の API・資格情報・ファイル・ブラウザ・サーバーが必要な例は EXPECTED_FAILURES に入れて、失敗しても通す（理由つき）。
// 使い方: node scripts/check-biz-examples.mjs [名前の部分一致]   （終了コード: 予期しない失敗があれば 1）
import { spawn } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, 'catalog', 'biz-library');
const tsx = join(import.meta.dirname, '..', 'node_modules', '.bin', 'tsx');

/** 失敗してよい例（環境が無いと動かないもの）。理由を書く */
const EXPECTED_FAILURES = {
  appRuntime: '32 文字以上の秘密の鍵が必要',
  chatwork: 'API トークンが必要',
  claudeStream: 'API キーとネットワークが必要',
  contractMatch: '接続先のサーバー（localhost:3000）が必要',
  dependencyAudit: '入力ファイル（audit.json）が必要',
  diffCoverage: '入力ファイル（coverage/lcov.info）が必要',
  email: 'メール送信サービスの API キーが必要',
  envConfig: '必須の環境変数（DATABASE_URL など）が必要',
  freeeApi: 'freee のアクセストークンが必要',
  googleApi: 'サービスアカウントの鍵が必要',
  kintoneApi: 'kintone の API トークンが必要',
  llmCache: 'API キーとネットワークが必要',
  llmEval: '評価の合格基準に達しないと終了コード 1 になる（例の仕様）',
  meetingNotes: 'API キーとネットワークが必要',
  rag: 'API キーとネットワークが必要',
  scrape: 'ネットワークが必要',
  slack: 'Slack の Webhook / トークンが必要',
  stripeApi: 'Stripe の API キーが必要',
  structuredOutput: 'API キーとネットワークが必要',
  tableImport: '入力ファイル（利用者一覧.xlsx）が必要',
  toolLoop: 'API キーとネットワークが必要',
  twilioSms: 'Twilio のアカウント SID が必要',
  visionExtract: '入力ファイル（invoice.pdf）と API キーが必要',
  wsClient: 'ブラウザ（window）が必要',
  xlsxRead: '入力ファイル（利用者一覧.xlsx）が必要',
};

const before = new Set(readdirSync(dir));
const filter = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.example.ts') && (!filter || f.includes(filter))).sort();
const run = (f) =>
  new Promise((resolve) => {
    const p = spawn(tsx, [f], { cwd: dir, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    const t = setTimeout(() => { p.kill('SIGKILL'); resolve({ f, ok: false, err: '25 秒でタイムアウト' }); }, 25_000);
    p.on('close', (code) => { clearTimeout(t); resolve({ f, ok: code === 0, err: err.split('\n').filter(Boolean).slice(-4).join('\n') }); });
  });

const results = [];
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (next < files.length) results.push(await run(files[next++])); }));

// 使用例が作業ディレクトリに残したファイル（data.db・index.html など）を片づける
for (const f of readdirSync(dir)) if (!before.has(f)) rmSync(join(dir, f), { recursive: true, force: true });

const name = (f) => f.replace('.example.ts', '');
const unexpected = results.filter((r) => !r.ok && !(name(r.f) in EXPECTED_FAILURES)).sort((a, b) => a.f.localeCompare(b.f));
const fixed = results.filter((r) => r.ok && name(r.f) in EXPECTED_FAILURES);
console.log(`${results.length} 件の使用例を実行: 成功 ${results.filter((r) => r.ok).length}、想定内の失敗 ${results.filter((r) => !r.ok && name(r.f) in EXPECTED_FAILURES).length}、予期しない失敗 ${unexpected.length}`);
for (const r of fixed) console.log(`  （参考）${r.f} は成功した。EXPECTED_FAILURES から外してよい`);
for (const r of unexpected) console.log(`\n== ${r.f}\n${r.err}`);
process.exit(unexpected.length ? 1 : 0);
