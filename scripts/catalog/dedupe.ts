/**
 * 品質レビュー（2026-11）: 重複スニペットの整理。冪等。
 *  1. コメント・空白を除いた実装コードが同一のスニペットは 1 件だけ残す（複数プロジェクトからの重複取り込み）。
 *  2. 同名で内容が異なるものは、取り込み元プロジェクト名をタイトルに付けて区別できるようにする。
 * Usage: tsx scripts/catalog/dedupe.ts [--dry]
 */
import { createHash } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';

const DRY = process.argv.includes('--dry');
const store = new CatalogStore();
const all = (await store.list()).sort((a, b) => String(a.source?.path ?? '').localeCompare(String(b.source?.path ?? '')) || a.id.localeCompare(b.id));
const normalize = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|#).*$/gm, '').replace(/\s+/g, '');
const fingerprint = (s: (typeof all)[number]) => createHash('sha256').update(s.files.filter((f) => f.role === 'implementation').map((f) => `${f.name}\n${normalize(f.code)}`).join('\n--\n')).digest('hex');

const kept = new Map<string, (typeof all)[number]>();
const removed: { title: string; source: string; sameAs: string }[] = [];
for (const s of all) {
  const key = fingerprint(s);
  const first = kept.get(key);
  if (!first) {
    kept.set(key, s);
    continue;
  }
  removed.push({ title: s.title, source: String(s.source?.path ?? ''), sameAs: String(first.source?.path ?? '') });
  if (!DRY) await unlink(join(projectRoot, 'data', 'snippets', `${s.id}.json`));
}

const remaining = [...kept.values()];
const byTitle = new Map<string, typeof remaining>();
for (const s of remaining) byTitle.set(s.title, [...(byTitle.get(s.title) ?? []), s]);
let renamed = 0;
for (const [title, group] of byTitle) {
  if (group.length < 2) continue;
  const used = new Set<string>();
  for (const s of group) {
    const project = String(s.source?.path ?? '').split('/')[0] || 'misc';
    let next = `${title}（${project}）`;
    for (let n = 2; used.has(next); n++) next = `${title}（${project} ${n}）`;
    used.add(next);
    if (s.title === next) continue;
    s.title = next;
    renamed++;
    if (!DRY) await store.write(s);
  }
}

if (!DRY) {
  await mkdir(join(projectRoot, 'reports'), { recursive: true });
  await writeFile(join(projectRoot, 'reports/dedupe.json'), JSON.stringify({ removedCount: removed.length, renamed, removed }, null, 2) + '\n');
}
console.log(`removed ${removed.length} exact duplicates, renamed ${renamed} same-title snippets${DRY ? ' (dry run)' : ''}`);
