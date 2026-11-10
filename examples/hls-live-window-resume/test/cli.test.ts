import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "missed": 2,
    "next": [
      {
        "sequence": 12,
        "discontinuity": 2,
        "url": "https://broadcast.example/live/12.ts",
        "duration": 6
      },
      {
        "sequence": 13,
        "discontinuity": 3,
        "url": "https://broadcast.example/live/13.ts",
        "duration": 6.5
      }
    ]
  });
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Untrusted HLS segment URL");
});
