import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const args = ["samples/pages.json"];
const run = (...inputs: string[]) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', ...inputs,
], { encoding: 'utf8' });

describe('seo-sitemap CLI', () => {
  it('サンプルを処理して期待する結果を返す', () => {
    const result = run(...args);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toEqual("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n<url><loc>https://example.com/</loc></url>\n<url><loc>https://example.com/guide?lang=ja&amp;view=all</loc><lastmod>2026-11-08</lastmod></url>\n</urlset>\n");
  });

  it('入力が開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing-input', ...args.slice(1));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
