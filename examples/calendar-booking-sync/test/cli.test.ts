import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('calendar-booking-sync CLI', () => {
  it('連携シナリオから期待する結果を返す', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      "batch": {
        "mode": "full",
        "nextSyncToken": "fresh-sync",
        "changes": [
          {
            "kind": "upsert",
            "event": {
              "id": "booking-1",
              "summary": "予約"
            }
          },
          {
            "kind": "delete",
            "id": "gone"
          },
          {
            "kind": "upsert",
            "event": {
              "id": "skip-one",
              "status": "cancelled",
              "recurringEventId": "weekly",
              "originalStartTime": {
                "date": "2026-11-10"
              }
            }
          }
        ]
      },
      "queryTokens": [
        [
          "expired",
          null
        ],
        [
          "expired",
          "old-next"
        ],
        [
          null,
          null
        ],
        [
          null,
          "fresh-next"
        ]
      ]
    });
  });

  it('ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
