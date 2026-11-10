import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "corners": [
      {
        "x": 98.5,
        "y": 200.5
      },
      {
        "x": 104.5,
        "y": 203.5
      },
      {
        "x": 106.5,
        "y": 199.5
      },
      {
        "x": 100.5,
        "y": 196.5
      }
    ],
    "bounds": {
      "minX": 98.5,
      "minY": 196.5,
      "maxX": 106.5,
      "maxY": 203.5
    }
  });
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Singular or invalid world file");
});
