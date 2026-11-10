import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "alert": {
      "sender": "alerts@example.invalid",
      "identifier": "fixture-2",
      "sent": "2026-11-10T09:02:00+09:00"
    },
    "type": "Cancel",
    "scope": "Public",
    "status": "Test",
    "references": [
      {
        "sender": "alerts@example.invalid",
        "identifier": "fixture-1",
        "sent": "2026-11-10T09:00:00+09:00"
      }
    ]
  });
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("CAP status mismatch");
});
