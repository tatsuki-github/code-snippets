import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "method": "POST",
    "url": "https://sheets.googleapis.com/v4/spreadsheets/fixture-sheet/values/'Customer''s%20Intake'!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
    "body": {
      "majorDimension": "ROWS",
      "values": [
        [
          "=IMPORTDATA(\"https://untrusted.example\")",
          "00042",
          true
        ],
        [
          "熊本",
          0,
          false
        ]
      ]
    }
  });
});
