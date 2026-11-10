import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('lighthouse-performance-gate CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(1);
    expect(JSON.parse(result.stdout)).toEqual({
      "url": "https://example.com/checkout",
      "runs": 3,
      "medians": {
        "lcpMs": 2600,
        "cls": 0.07,
        "tbtMs": 180
      },
      "passes": false,
      "violations": [
        {
          "metric": "lcpMs",
          "actual": 2600,
          "limit": 2500
        }
      ]
    });
  });

  it('入力ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
