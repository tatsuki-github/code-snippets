import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([
    {
      "fullUrl": "urn:uuid:f81d4fae-7dec-11d0-a765-00a0c91e6bf6",
      "resourceType": "Patient",
      "references": []
    },
    {
      "fullUrl": "urn:uuid:6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "resourceType": "Observation",
      "references": [
        "urn:uuid:f81d4fae-7dec-11d0-a765-00a0c91e6bf6"
      ]
    }
  ]);
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Dangling FHIR UUID");
});
