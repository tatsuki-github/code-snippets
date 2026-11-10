import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const args = ["samples/en.json","samples/el.json"];
const run = (...inputs: string[]) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', ...inputs,
], { encoding: 'utf8' });

describe('locale-qa CLI', () => {
  it('サンプルを処理して期待する結果を返す', () => {
    const result = run(...args);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toEqual([
      {
        "path": "/title",
        "code": "missing-key"
      },
      {
        "path": "/counter",
        "code": "interpolation",
        "missing": [
          "count",
          "count"
        ],
        "extra": [
          "-count"
        ]
      },
      {
        "path": "/extra",
        "code": "extra-key"
      }
    ]);
  });

  it('入力が開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing-input', ...args.slice(1));
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
