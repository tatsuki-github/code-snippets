import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "records": [
      {
        "id": "oai:fixture:1",
        "datestamp": "2026-11-09",
        "deleted": false
      },
      {
        "id": "oai:fixture:2",
        "datestamp": "2026-11-10",
        "deleted": true
      }
    ],
    "token": " A+B & C ",
    "nextUrl": "https://archive.example/oai?verb=ListRecords&resumptionToken=+A%2BB+%26+C+"
  });
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Invalid OAI-PMH record");
});
