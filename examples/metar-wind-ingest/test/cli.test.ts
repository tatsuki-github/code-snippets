import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([
    {
      "station": "RJTT",
      "time": "101230Z",
      "direction": 240,
      "speed": 18,
      "gust": 28,
      "unit": "KT",
      "range": [
        200,
        280
      ]
    },
    {
      "station": "EGLL",
      "time": "101231Z",
      "direction": null,
      "speed": 3,
      "gust": null,
      "unit": "KT",
      "range": null
    },
    {
      "station": "KJFK",
      "time": "101232Z",
      "direction": 0,
      "speed": 0,
      "gust": null,
      "unit": "KT",
      "range": null
    }
  ]);
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Invalid METAR wind values");
});
