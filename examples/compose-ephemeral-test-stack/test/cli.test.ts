import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "project": "ci-build-4-2",
    "up": [
      "compose",
      "--project-name",
      "ci-build-4-2",
      "--file",
      "ci/compose.yml",
      "up",
      "--wait",
      "--wait-timeout",
      "60"
    ],
    "down": [
      "compose",
      "--project-name",
      "ci-build-4-2",
      "--file",
      "ci/compose.yml",
      "down",
      "--volumes",
      "--remove-orphans"
    ]
  });
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Invalid Compose test stack");
});
