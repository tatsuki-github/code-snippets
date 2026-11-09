#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { plan, readSite, verify, type Config } from './pipeline';
import { auditToMarkdown, auditWxr } from './lib/wpMigrationAudit';
import { toCloudflareRedirects, toCsv, toSeedRedirects } from './lib/wpRedirects';
import { prettyKey } from './lib/inventoryDiff';

const USAGE = `使い方:
  audit  <export.xml> [--out dir]                 移行前の監査(audit.md / audit.json)
  plan   <export.xml> --config c.json --out dir   リダイレクト・整えた WXR・取り込み後の補完(patches.jsonl)・スラッグの計画
  verify <export.xml> <target.json> --config c.json   移行先の一覧(JSON の配列: group・slug・status・date)と突き合わせ。違いがあれば終了コード 1`;

function arg(args: string[], name: string): string | undefined { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }
function loadConfig(path: string | undefined): Config { if (!path) throw new Error('--config が必要です'); return JSON.parse(readFileSync(path, 'utf8')) as Config; }
function write(dir: string, name: string, data: string) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), data); console.log(`書き出し: ${join(dir, name)}`); }

const [cmd, file, ...rest] = process.argv.slice(2);
try {
  if (!cmd || !file || !['audit', 'plan', 'verify'].includes(cmd)) { console.log(USAGE); process.exit(cmd ? 2 : 0); }
  const xml = readFileSync(file, 'utf8');
  if (cmd === 'audit') {
    const a = auditWxr(readSite(xml)); const out = arg(rest, '--out');
    if (out) { write(out, 'audit.md', auditToMarkdown(a)); write(out, 'audit.json', JSON.stringify(a, null, 2)); }
    else console.log(auditToMarkdown(a));
  } else if (cmd === 'plan') {
    const cfg = loadConfig(arg(rest, '--config')); const out = arg(rest, '--out'); if (!out) throw new Error('--out が必要です');
    const p = plan(xml, cfg);
    write(out, 'audit.md', auditToMarkdown(p.audit));
    write(out, 'redirects.seed.json', JSON.stringify({ version: '1', redirects: toSeedRedirects(p.redirects.flat) }, null, 2));
    write(out, 'redirects.csv', toCsv(p.redirects.flat));
    const cf = toCloudflareRedirects(p.redirects.flat); write(out, '_redirects', cf.text);
    write(out, 'redirects.query-rules.json', JSON.stringify(p.redirects.queryRules, null, 2));
    write(out, 'redirects.issues.json', JSON.stringify({ issues: p.redirects.issues, skipped: p.redirects.skipped, cloudflareSkipped: cf.skipped }, null, 2));
    write(out, 'prepared.xml', p.content.xml);
    write(out, 'patches.jsonl', p.patches.map((x) => JSON.stringify(x)).join('\n') + '\n');
    write(out, 'slugs.csv', 'id,type,collection,original,slug,changes\n' + p.slugs.map((s) => [s.id, s.type, s.collection, s.original, s.slug, s.changes.join('+')].join(',')).join('\n') + '\n');
    console.log(`\n本文を整えた投稿 ${p.content.replaced} 件 / リダイレクト ${p.redirects.flat.length} 件(問題 ${p.redirects.issues.length}) / 補完 ${p.patches.length} 件 / 展開できないショートコード ${Object.keys(p.content.unknownShortcodes).join('・') || 'なし'}`);
  } else {
    const cfg = loadConfig(arg(rest, '--config')); const targetPath = rest.find((r) => !r.startsWith('--') && r !== arg(rest, '--config')); if (!targetPath) throw new Error('移行先の一覧(target.json)が必要です');
    const d = verify(readSite(xml), JSON.parse(readFileSync(targetPath, 'utf8')), cfg);
    console.log(JSON.stringify({ ok: d.ok, counts: d.counts, missing: d.missing.map((e) => prettyKey(`${e.group}:${e.locale ?? ''}:${e.slug}`)), extra: d.extra.map((e) => `${e.group}/${e.slug}`), statusMismatch: d.statusMismatch, dateMismatch: d.dateMismatch, duplicatesInTarget: d.duplicatesInTarget }, null, 2));
    process.exit(d.ok ? 0 : 1);
  }
} catch (e) { console.error(`エラー: ${(e as Error).message}`); process.exit(1); }
