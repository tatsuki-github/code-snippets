import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const run = (...args: string[]) => spawnSync(process.execPath, [join(root, 'node_modules/tsx/dist/cli.mjs'), join(root, 'src/cli.ts'), ...args], { cwd: root, encoding: 'utf8' });
const sample = join(root, 'samples/site.xml'); const config = join(root, 'samples/config.json');

describe('cli', () => {
  it('使い方を表示。不明なコマンドは終了コード 2', () => {
    expect(run().status).toBe(0); expect(run().stdout).toContain('使い方');
    expect(run('nope', sample).status).toBe(2);
  });
  it('audit: Markdown を表示。--out で audit.md / audit.json', () => {
    const r = run('audit', sample); expect(r.status).toBe(0); expect(r.stdout).toContain('# 移行前の監査: ひだまり日記');
    const out = mkdtempSync(join(tmpdir(), 'wp-audit-')); expect(run('audit', sample, '--out', out).status).toBe(0);
    expect(readdirSync(out).sort()).toEqual(['audit.json', 'audit.md']); expect(JSON.parse(readFileSync(join(out, 'audit.json'), 'utf8')).risks.length).toBeGreaterThan(5);
  });
  it('plan: 成果物を書き出す(seed 形式のリダイレクト・_redirects・整えた WXR・補完・スラッグ)', () => {
    const out = mkdtempSync(join(tmpdir(), 'wp-plan-')); const r = run('plan', sample, '--config', config, '--out', out);
    expect(r.status).toBe(0); expect(r.stdout).toContain('本文を整えた投稿 3 件');
    expect(readdirSync(out).sort()).toEqual(['_redirects', 'audit.md', 'patches.jsonl', 'prepared.xml', 'redirects.csv', 'redirects.issues.json', 'redirects.query-rules.json', 'redirects.seed.json', 'slugs.csv']);
    const seed = JSON.parse(readFileSync(join(out, 'redirects.seed.json'), 'utf8')); expect(seed.version).toBe('1'); expect(seed.redirects[0]).toMatchObject({ type: 301, enabled: true, groupName: 'WordPress migration' });
    expect(readFileSync(join(out, 'patches.jsonl'), 'utf8').trim().split('\n')).toHaveLength(11);
    expect(run('plan', sample, '--config', config).status).toBe(1); // --out なし
    expect(run('plan', sample, '--out', out).stderr).toContain('--config');
  });
  it('verify: 一致なら終了コード 0、違いがあれば 1', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wp-verify-'));
    const out = join(dir, 'plan'); run('plan', sample, '--config', config, '--out', out);
    const target = join(dir, 'target.json');
    const slugs = readFileSync(join(out, 'slugs.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
    const st: Record<string, string> = { '4': 'draft', '5': 'draft', '6': 'draft' };
    writeFileSync(target, JSON.stringify(slugs.map(([id, , col, , slug]) => ({ group: col, slug, status: st[id!] ?? 'published' }))));
    expect(run('verify', sample, target, '--config', config).status).toBe(0);
    writeFileSync(target, JSON.stringify([]));
    const bad = run('verify', sample, target, '--config', config); expect(bad.status).toBe(1); expect(JSON.parse(bad.stdout).missing).toContain('posts/桜の季節');
    expect(run('verify', sample, '--config', config).stderr).toContain('target.json');
  });
});
