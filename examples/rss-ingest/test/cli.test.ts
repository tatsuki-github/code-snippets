import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const args = ["samples/a.xml","samples/b.xml"];
const run = (...inputs: string[]) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', ...inputs,
], { encoding: 'utf8' });

describe('rss-ingest CLI', () => {
  it('サンプルを処理して期待する結果を返す', () => {
    const result = run(...args);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toEqual({
      "articles": [
        {
          "sourceId": "samples/a.xml",
          "title": "Alpha",
          "url": "https://example.com/alpha",
          "guid": null,
          "publishedAt": "2026-06-10T12:00:00.000Z"
        },
        {
          "sourceId": "samples/b.xml",
          "title": "Beta",
          "url": null,
          "guid": "internal-2",
          "publishedAt": null
        }
      ],
      "duplicate": 1,
      "skipped": 1
    });
  });

  it('入力が開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing-input', ...args.slice(1));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
