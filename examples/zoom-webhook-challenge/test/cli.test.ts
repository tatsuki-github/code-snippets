import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "challenge": {
      "kind": "challenge",
      "plainToken": "challenge-1",
      "encryptedToken": "61777b600543eda75c8523f97acde160409ac5c1b5f06c338ce9e75b6a3ef327"
    },
    "tampered": {
      "kind": "unauthorized"
    }
  });
});
