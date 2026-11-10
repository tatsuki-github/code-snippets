import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "event": {
      "listId": "list-1",
      "type": "unsubscribe",
      "email": "member@example.com",
      "firedAt": "2026-09-21 09:00:00"
    },
    "unknownList": null,
    "duplicateRejected": true
  });
});
