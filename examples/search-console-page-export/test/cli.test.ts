import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "offsets": [
      0,
      1,
      2
    ],
    "rows": [
      {
        "keys": [
          "/help"
        ],
        "clicks": 2,
        "impressions": 10,
        "ctr": 0.2,
        "position": 3
      },
      {
        "keys": [
          "/pricing"
        ],
        "clicks": 1,
        "impressions": 8,
        "ctr": 0.125,
        "position": 4
      }
    ]
  });
});
