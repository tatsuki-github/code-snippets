import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('stripe-feature-sync CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      "active": [
        "automation",
        "exports",
        "reports"
      ],
      "added": [
        "automation",
        "reports"
      ],
      "removed": [
        "legacy"
      ],
      "cursors": [
        null,
        "ent_2"
      ]
    });
  });

  it('入力ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
