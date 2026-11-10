import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([
    {
      "id": "1",
      "source": "/warehouse",
      "type": "item.checked",
      "dedupeKey": "[\"/warehouse\",\"1\"]",
      "data": {
        "sku": "A"
      }
    },
    {
      "id": "1",
      "source": "/dispatch",
      "type": "item.checked",
      "dedupeKey": "[\"/dispatch\",\"1\"]",
      "data": {
        "sku": "A"
      }
    },
    null
  ]);
});
