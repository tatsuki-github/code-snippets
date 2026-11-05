/**
 * 品質レビュー（2026-11）で見つかった「そのまま他案件に流用できない」スニペットを整理する。
 *  - 削除: 実在の社員メールアドレスなど個人情報・組織固有の許可リストを含むもの
 *  - draft へ降格: 元アプリのドメイン概念（セッション・ワークスペース・Cosmos・Bedrock 等）や
 *    社内固有名（narekomu / KC など）に依存しており、改変なしでは使えないもの
 * 何度実行しても同じ結果になる（冪等）。結果は reports/app-specific-triage.json に書き出す。
 * Usage: tsx scripts/catalog/triage-app-specific.ts [--dry]
 */
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';

const DRY = process.argv.includes('--dry');
const DELETE_TITLES = new Set(['authConstants', 'outbounderAdmin']);
const EXPLICIT_APP_SPECIFIC = new Set([
  'kcLibraryAgentPresets', 'kcLibraryAgentTypes', 'ensure-wt-profiles', 'daily_reports', 'jwwSidecar',
  // 固定の API パス・独自の環境変数名・固定の認証フローに結びついているもの
  'audit-client', 'clones', 'authSuccessRedirect', 'registerCostSchedulerEnabled', 'concurrency', 'isAutoAllowStaticWebAppsEnabled', 'parseApiLogPath', 'access', 'useRecentFiles', 'isAzureStaticWebAppsCorsOrigin', 'apiAuthToken',
]);
// 社内固有名だけを汎用名へ置き換えれば再利用できるもの
const NEUTRALIZE: { title: string; replace: [string, string][]; note: string }[] = [
  { title: 'startLocalRedis', replace: [['narekomu-redis', 'local-redis']], note: 'コンテナ名を汎用名（local-redis）へ変更。' },
];
const DOMAIN = /\b(session|chatbot|voucher|workspace|tenant|cosmos|vector ?store|azure|openai|bedrock|knowledge|graph|nova|agent[-_ ]?studio|licen[cs]e|billing|bell|menu|entra|msal|redis|sid_|cookie|supabase|owntra|ekiden|runners|sb_|notion|jobcan|ranks?|school)/gi;
const ORG = /narekomu|knowledgecommunication|kc-library/i;
const NOTE = 'アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。';

const store = new CatalogStore();
const all = await store.list();
const deleted: string[] = [];
const demoted: { title: string; source: string; reason: string }[] = [];

for (const s of all) {
  const source = String(s.source?.path ?? '');
  if (source.startsWith('scripts/catalog/')) continue; // 本リポジトリで作成した汎用スニペットは対象外
  if (DELETE_TITLES.has(s.title) && /knowledgecommunication/i.test(s.files.map((f) => f.code).join('\n'))) {
    deleted.push(`${s.title} (${source})`);
    if (!DRY) await unlink(join(projectRoot, 'data', 'snippets', `${s.id}.json`));
    continue;
  }
  const neutral = NEUTRALIZE.find((n) => n.title === s.title);
  if (neutral && s.files.some((f) => neutral.replace.some(([from]) => f.code.includes(from)))) {
    for (const f of s.files) for (const [from, to] of neutral.replace) f.code = f.code.split(from).join(to);
    s.description = s.description.replace('抽出時の変更: 変更なし。', `抽出時の変更: ${neutral.note}`);
    if (s.source) s.source.modified = true;
    if (!DRY) await store.write(s);
  }
  const impl = s.files.filter((f) => f.role === 'implementation').map((f) => f.code).join('\n');
  const domainHits = (impl.match(DOMAIN) ?? []).length;
  const reason = ORG.test(impl) ? '社内固有名' : EXPLICIT_APP_SPECIFIC.has(s.title) ? '社内固有の定義' : domainHits >= 5 ? `ドメイン依存語 ${domainHits} 回` : '';
  if (!reason) continue;
  demoted.push({ title: s.title, source, reason });
  if (s.reuse.status === 'draft' && s.tags.includes('app-specific')) continue;
  s.reuse.status = 'draft';
  if (!s.tags.includes('app-specific')) s.tags.push('app-specific');
  if (!s.reuse.limitations.includes(NOTE)) s.reuse.limitations.unshift(NOTE);
  if (!s.reuse.notFor.includes('他案件へのそのままの流用')) s.reuse.notFor.unshift('他案件へのそのままの流用');
  if (!DRY) await store.write(s);
}

if (!DRY) {
  await mkdir(join(projectRoot, 'reports'), { recursive: true });
  await writeFile(join(projectRoot, 'reports/app-specific-triage.json'), JSON.stringify({ deleted, demotedCount: demoted.length, demoted }, null, 2) + '\n');
}
console.log(`deleted ${deleted.length}, demoted to draft ${demoted.length}${DRY ? ' (dry run)' : ''}`);
