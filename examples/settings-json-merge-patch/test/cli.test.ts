import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "updated": {
      "notifications": {
        "email": true
      },
      "roles": [
        "viewer"
      ],
      "tenant": "shop-1"
    },
    "original": {
      "notifications": {
        "email": true,
        "sms": true
      },
      "roles": [
        "staff",
        "viewer"
      ],
      "tenant": "shop-1"
    }
  });
});
