/**
 * Register the authored app-stack library (scripts/catalog/stack-library/<area>/*): the building blocks freelance projects
 * start from — Next.js App Router, AI chat (Vercel AI SDK), RAG vector stores, Postgres (Drizzle / Prisma), Supabase,
 * auth products (Auth.js / Clerk / Entra External ID), FastAPI, monitoring (Sentry / Application Insights / OpenTelemetry),
 * Cloudflare Workers (Hono / D1), next-intl, and work-report / contract templates.
 * Each code snippet bundles its offline tests (role: test): `<name>.snippet-test.ts` is registered as `<name>.test.ts`
 * (npm run catalog:test-snippets) and `test_<name>.py` as is (npm run catalog:test-stack-python).
 * Idempotent by source.path. Usage: tsx scripts/catalog/register-stack-library.ts
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';
import { keepVerification, sameAuthored } from './authored';

type Dep = { name: string; import: string; range: string; notes: string };
type Area = keyof typeof AREAS;
type Spec = {
  main: string; dir: Area; extra?: string[]; example: string; test: string | null;
  title: string; purpose: string; tech: string[]; category: 'Utilities' | 'Components' | 'Hooks' | 'Config';
  runtime: 'node' | 'browser' | 'universal'; ssr: 'compatible' | 'client-only';
  tags: string[]; aliases: string[]; deps: Dep[]; caution: string; verified: string;
};
const AREAS = {
  nextjs: { label: 'Next.js App Router', tag: 'nextjs' },
  'ai-chat': { label: 'AI チャット（Vercel AI SDK）', tag: 'ai-sdk' },
  rag: { label: 'RAG のベクトルストア', tag: 'rag' },
  postgres: { label: 'Postgres（Drizzle / Prisma）', tag: 'postgres' },
  supabase: { label: 'Supabase', tag: 'supabase' },
  auth: { label: '認証サービスの組み込み', tag: 'auth' },
  fastapi: { label: 'FastAPI', tag: 'fastapi' },
  observability: { label: '監視（Sentry / Application Insights / OpenTelemetry）', tag: 'observability' },
  workers: { label: 'Cloudflare Workers（Hono / D1）', tag: 'cloudflare-workers' },
  express: { label: 'Express（Node.js の API）', tag: 'express' },
  i18n: { label: '多言語化（next-intl）', tag: 'i18n' },
  templates: { label: '案件運営のテンプレート', tag: '納品・案件運営' },
} as const;
const SECRETS = '秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。';

// 各分野の仕様は stack-library/<area>/specs.json（分野ごとに 1 ファイル）
const SPECS: Spec[] = [];
const root = join(projectRoot, 'scripts/catalog/stack-library');
for (const area of Object.keys(AREAS) as Area[]) {
  const list = JSON.parse(await readFile(join(root, area, 'specs.json'), 'utf8')) as Omit<Spec, 'dir'>[];
  for (const s of list) SPECS.push({ ...s, dir: area });
}

const kindOf = (name: string) =>
  /\.tsx$/.test(name) ? 'tsx' : /\.ts$/.test(name) ? 'ts' : /\.py$/.test(name) ? 'py' : /\.sql$/.test(name) ? 'sql' : /\.prisma$/.test(name) ? 'prisma'
    : /\.json$/.test(name) ? 'json' : /\.toml$/.test(name) ? 'toml' : /\.md$/.test(name) ? 'md' : 'other';
const LANG = { ts: 'typescript', tsx: 'tsx', py: 'python', sql: 'sql', prisma: 'prisma', json: 'json', toml: 'toml', md: 'markdown', other: 'text' } as const;
const ENV = {
  ts: 'Node.js 20 以上（ESM・TypeScript strict）。',
  tsx: 'Node.js 20 以上・React 19（TypeScript strict）。',
  py: 'Python 3.10 以上。',
  sql: 'PostgreSQL 15 以上（D1 用は SQLite 互換）。',
  prisma: 'Prisma 7 系（prisma-client ジェネレーター）。',
  json: '', toml: '', md: '', other: '',
} as const;
const stdlib = (() => {
  const r = spawnSync(process.env.PYTHON || 'python3', ['-c', 'import sys, json; print(json.dumps(sorted(sys.stdlib_module_names)))'], { encoding: 'utf8' });
  if (r.status !== 0) throw Error('Python 3.10 以上が必要です（標準ライブラリの一覧を取得します）');
  return new Set<string>(JSON.parse(r.stdout));
})();

const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(existing.map((s) => [String(s.source?.path ?? ''), s]));
const now = new Date().toISOString();
const seen = new Set<string>();
const used = new Set<string>();
let updated = 0;
let added = 0;
for (const s of SPECS) {
  const kind = kindOf(s.main);
  const area = AREAS[s.dir];
  const rel = `scripts/catalog/stack-library/${s.dir}/${s.main}`;
  if (seen.has(rel)) throw Error(`仕様が重複しています: ${rel}`);
  seen.add(rel);
  const prev = bySource.get(rel);
  const read = async (f: string) => {
    used.add(`${s.dir}/${f}`);
    return (await readFile(join(root, s.dir, f), 'utf8')).replace(/\r\n/g, '\n');
  };
  const impls = await Promise.all([s.main, ...(s.extra ?? [])].map(async (n) => ({ name: n.split('/').pop()!, language: LANG[kindOf(n)], code: await read(n), role: 'implementation' as const, src: n })));
  const exampleExt = s.example.slice(s.example.lastIndexOf('.'));
  const example = { name: `example${exampleExt}`, language: LANG[kindOf(s.example)], code: await read(s.example), role: 'example' as const };
  const tests = s.test
    ? [{ name: s.test.endsWith('.snippet-test.ts') ? s.test.replace(/\.snippet-test\.ts$/, '.test.ts') : s.test, language: LANG[kindOf(s.test)], code: await read(s.test), role: 'test' as const }]
    : [];
  const codeFiles = impls.filter((f) => /\.(tsx?|py)$/.test(f.name));
  const analyzed = analyzeFiles(impls.map(({ src: _src, ...f }) => f));
  const local = new Set(impls.map((f) => f.name.replace(/\.(py|tsx?)$/, '')));
  const isPy = kind === 'py';
  const depName = (imp: string) => (imp.startsWith('node:') ? imp.slice(5).split('/')[0]! : isPy ? imp : imp.startsWith('@') ? imp.split('/').slice(0, 2).join('/') : imp.split('/')[0]!);
  const declared = new Set<string>();
  const dependencies = new Map<string, { name: string; range: string | null; kind: 'runtime' | 'builtin'; notes: string }>();
  for (const imp of [...new Set(analyzed.imports)].filter((x) => !x.startsWith('.') && !x.startsWith('@/'))) {
    const name = depName(imp);
    const dep = s.deps.find((d) => imp === d.import || imp.startsWith(`${d.import}/`) || imp.startsWith(`${d.import}.`));
    const top = imp.split(/[./]/)[0]!;
    if (dep) {
      declared.add(dep.name);
      const notes = isPy ? `pip install ${dep.name}。${dep.notes}` : name === dep.name ? dep.notes : `型定義は ${dep.name}（npm install -D ${dep.name}）。${dep.notes}`;
      dependencies.set(name, { name, range: name === dep.name || isPy ? dep.range : null, kind: 'runtime', notes });
    } else if (imp.startsWith('node:')) dependencies.set(name, { name, range: null, kind: 'builtin', notes: 'Node.js の標準モジュール。' });
    else if (imp === 'cloudflare:workers') dependencies.set(name, { name, range: null, kind: 'builtin', notes: 'Cloudflare Workers の組み込みモジュール。' });
    else if (isPy && local.has(top)) dependencies.set(name, { name, range: null, kind: 'builtin', notes: `同梱のファイル（${top}.py）。同じフォルダーに置く。` });
    else if (isPy && stdlib.has(top)) dependencies.set(name, { name, range: null, kind: 'builtin', notes: 'Python の標準ライブラリ。' });
    else throw Error(`${rel}: 仕様の deps にない import です: ${imp}`);
  }
  const unused = s.deps.filter((d) => !declared.has(d.name));
  if (codeFiles.length && unused.length) throw Error(`${rel}: 実装が import していない deps があります: ${unused.map((d) => d.name).join(', ')}`);
  const isCode = codeFiles.length > 0;
  const install = s.deps.map((d) => d.name).join(' ');
  const env = [ENV[kind], isPy && install ? `pip install ${install}。` : !isPy && s.deps.length ? `npm install ${install}。` : ''].filter(Boolean).join('');
  const testName = tests[0]?.name;
  const isTemplate = s.dir === 'templates';
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: prev?.id ?? randomUUID(), title: s.title,
    description: [
      s.purpose,
      `前提・注意: ${s.caution}`,
      ...(env ? [`動作環境: ${env}`] : []),
      `検証: ${s.verified}`,
      '出典: 本リポジトリで作成（scripts/catalog/stack-library）。',
    ].join('\n'),
    technologies: s.tech,
    category: s.category,
    tags: [LANG[kind], area.tag, area.label, ...(isTemplate ? [] : ['案件の土台']), ...s.tags, 'authored'],
    files: [...impls.map(({ src: _src, ...f }) => f), example, ...tests], favorite: prev?.favorite ?? false, createdAt: prev?.createdAt ?? now, updatedAt: now, revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: 'ready', purpose: s.purpose,
      useCases: [isTemplate ? `${area.label}として、案件の開始時・月末に使う。` : `${area.label}を新しい案件に組み込むときの土台として。`, s.purpose],
      notFor: isTemplate
        ? ['法的助言の代わりにすること（契約内容は専門家に確認する）', '取引先の様式が決まっている案件で、そちらを置き換えること']
        : ['内容を確認せずそのまま本番へ適用すること', '既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと'],
      aliases: [s.main, area.label, ...s.aliases, ...s.tags],
      runtime: s.runtime, ssr: s.ssr,
      dependencies: [...dependencies.values()],
      requirements: [...(env ? [env] : []), ...(isTemplate ? [] : [SECRETS])],
      exports: analyzed.exports, exampleFiles: [example.name],
      steps: [
        isTemplate ? '案件の契約形態（準委任・請負）と取引先の様式の有無を確認する。' : '対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。',
        `${impls.map((f) => f.name).join('、')} を配置する${isCode ? '（import のパスを調整する）' : ''}。`,
        `${example.name} を参考に組み込む。`,
        ...(testName ? [`同梱のテスト（${testName}）を同じフォルダーに置き、${isPy ? 'pytest' : 'vitest'} で実行する（外部サービスには接続しない）。`] : []),
        ...(isTemplate ? ['〔 〕の箇所を埋め、相手先と内容をすり合わせる。'] : ['開発環境で、実際のサービスへの接続と画面・API の動きを確認する。']),
      ],
      adaptations: isTemplate
        ? ['取引先の書式・用語に合わせて項目を足し引きする。', '金額・日付・氏名などは案件ごとに埋め、雛形には残さない。']
        : ['環境変数の名前・ルートのパス・テーブル名を案件に合わせる。', 'エラーの形・ログ出力を既存の設計に合わせる。'],
      invariants: isTemplate
        ? ['法的助言ではない旨の注記を消さない。', '個人名・社名・金額を雛形に書き込まない。']
        : [SECRETS, '入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。'],
      limitations: [s.caution, s.verified, ...(isTemplate ? [] : ['実際のサービスへの接続・権限・費用は利用先で確認する。'])],
      checks: [
        ...(isCode ? [`対象の案件の型検査・${isPy ? 'pytest' : 'lint'} を実行する。`] : []),
        ...(testName ? [`同梱のテスト（${testName}）を実行する${isPy ? `（pip install ${install} pytest）` : ''}。`] : []),
        `${example.name} の内容を開発環境で試す。`,
        ...(isTemplate ? ['相手先と条項・様式をすり合わせ、必要なら専門家に確認する。'] : ['未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。']),
      ],
    },
    source: { path: rel, commit: null, sha256: createHash('sha256').update(impls.map((f) => f.code).join('\n')).digest('hex'), modified: false },
    provenance: impls.map((f) => ({ file: f.name, path: `scripts/catalog/stack-library/${s.dir}/${f.src}`, commit: null, note: '本リポジトリで作成。' })),
  });
  if (sameAuthored(prev, snippet)) continue;
  await store.write(keepVerification(prev, snippet));
  if (prev) updated++;
  else added++;
}
// 置いたのにどの仕様からも参照されないファイルを見落とさない
for (const area of Object.keys(AREAS) as Area[]) {
  const walk = async (dir: string, prefix = ''): Promise<string[]> =>
    (await readdir(join(root, dir, prefix), { withFileTypes: true })).flatMap((e) => (e.isDirectory() ? [] : [`${prefix}${e.name}`]))
      .concat(...(await Promise.all((await readdir(join(root, dir, prefix), { withFileTypes: true })).filter((e) => e.isDirectory() && e.name !== '__pycache__').map((e) => walk(dir, `${prefix}${e.name}/`)))));
  for (const f of await walk(area)) if (f !== 'specs.json' && !used.has(`${area}/${f}`)) throw Error(`どの仕様からも使われていないファイル: ${area}/${f}`);
}
console.log(`updated ${updated}, registered ${added} app-stack snippets`);
