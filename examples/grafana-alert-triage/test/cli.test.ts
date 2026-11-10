import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "events": [
      {
        "key": "[1,\"ab1\",\"2026-09-21T01:00:00Z\",\"firing\",null]",
        "fingerprint": "ab1",
        "status": "firing",
        "at": "2026-09-21T01:00:00.000Z"
      },
      {
        "key": "[1,\"ab1\",\"2026-09-21T01:00:00Z\",\"resolved\",\"2026-09-21T01:05:00Z\"]",
        "fingerprint": "ab1",
        "status": "resolved",
        "at": "2026-09-21T01:05:00.000Z"
      }
    ],
    "truncated": 2,
    "complete": false
  });
});
