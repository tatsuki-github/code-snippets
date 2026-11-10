import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('github-pr-review-intake CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      "jobs": [
        {
          "repository": "example/demo",
          "number": 42,
          "baseRef": "main",
          "headSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "deliveryId": "a1111111-b222-4333-8444-555555555555"
        }
      ],
      "duplicate": 1,
      "ignored": 1
    });
  });

  it('入力ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
