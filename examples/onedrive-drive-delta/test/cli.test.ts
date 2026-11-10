import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "changes": [
      {
        "id": "old",
        "removed": true,
        "item": {
          "id": "old",
          "deleted": {
            "state": "deleted"
          }
        }
      },
      {
        "id": "new",
        "removed": false,
        "item": {
          "id": "new",
          "name": "new.pdf"
        }
      }
    ],
    "checkpoint": "https://graph.microsoft.com/v1.0/me/drive/root/delta?token=checkpoint"
  });
});
