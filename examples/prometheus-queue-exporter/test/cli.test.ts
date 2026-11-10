import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "contentType": "text/plain; version=0.0.4; charset=utf-8",
    "text": "# HELP queue_depth Pending jobs\n# TYPE queue_depth gauge\nqueue_depth{queue=\"critical\\n\\\"a\\\"\",region=\"jp\"} 3\nqueue_depth{queue=\"default\",region=\"jp\"} 0\n"
  });
});
