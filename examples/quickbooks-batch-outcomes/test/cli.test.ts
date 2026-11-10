import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([
    {
      "id": "invoice-1",
      "status": "success",
      "item": {
        "bId": "invoice-1",
        "Invoice": {
          "Id": "42"
        }
      }
    },
    {
      "id": "invoice-2",
      "status": "fault",
      "codes": [
        "610"
      ]
    },
    {
      "id": "invoice-3",
      "status": "unknown"
    }
  ]);
});
