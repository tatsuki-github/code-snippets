import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "complete": false,
    "output": [
      {
        "type": "Patient",
        "url": "https://bulk.example/export/patients.ndjson",
        "bearer": true
      }
    ],
    "errors": [
      {
        "type": "OperationOutcome",
        "url": "https://bulk.example/export/errors.ndjson",
        "bearer": true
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
  expect(result.stderr).toContain("Untrusted or duplicate FHIR export URL");
});
