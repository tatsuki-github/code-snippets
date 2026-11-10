import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "measurement": {
      "client_id": "1234.1790000000",
      "events": [
        {
          "name": "purchase",
          "params": {
            "transaction_id": "T-111",
            "currency": "USD",
            "value": 13.4,
            "items": [
              {
                "item_id": "TEA",
                "quantity": 2,
                "price": 4.95
              },
              {
                "item_id": "CUP",
                "quantity": 1,
                "price": 3.5
              }
            ]
          }
        }
      ]
    },
    "withoutConsent": null
  });
});
