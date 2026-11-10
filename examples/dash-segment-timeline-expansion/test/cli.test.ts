import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([
    {
      "time": 10,
      "duration": 5
    },
    {
      "time": 15,
      "duration": 5
    },
    {
      "time": 20,
      "duration": 5
    },
    {
      "time": 25,
      "duration": 4
    },
    {
      "time": 29,
      "duration": 4
    },
    {
      "time": 33,
      "duration": 4
    }
  ]);
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Unbounded or misaligned DASH repeat");
});
