import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const args = ["samples/scans.json"];
const run = (...inputs: string[]) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', ...inputs,
], { encoding: 'utf8' });

describe('barcode-loading-check CLI', () => {
  it('サンプルを処理して期待する結果を返す', () => {
    const result = run(...args);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toEqual({
      "complete": false,
      "accepted": [
        "001",
        "002"
      ],
      "missing": [
        "003"
      ],
      "duplicate": [
        {
          "eventId": "e3",
          "barcode": "002"
        }
      ],
      "unexpected": [
        {
          "eventId": "e4",
          "barcode": "999"
        }
      ],
      "replayed": 1
    });
  });

  it('入力が開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing-input', ...args.slice(1));
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
