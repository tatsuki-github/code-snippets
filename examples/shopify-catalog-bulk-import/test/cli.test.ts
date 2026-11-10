import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([
    {
      "id": "gid://shopify/Product/1",
      "title": "茶葉",
      "variants": [
        {
          "id": "gid://shopify/ProductVariant/11",
          "sku": "TEA-100"
        },
        {
          "id": "gid://shopify/ProductVariant/12",
          "sku": null
        }
      ]
    },
    {
      "id": "gid://shopify/Product/2",
      "title": "茶器",
      "variants": []
    }
  ]);
});
