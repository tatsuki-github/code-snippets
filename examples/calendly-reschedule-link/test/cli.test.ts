import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([
    {
      "kind": "created",
      "uri": "https://api.calendly.com/scheduled_events/new/invitees/i2",
      "previous": "https://api.calendly.com/scheduled_events/old/invitees/i1"
    },
    {
      "kind": "canceled",
      "uri": "https://api.calendly.com/scheduled_events/old/invitees/i1",
      "rescheduled": true,
      "next": "https://api.calendly.com/scheduled_events/new/invitees/i2"
    }
  ]);
});
