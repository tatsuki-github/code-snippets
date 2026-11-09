import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (stamp: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', 'samples/events.json', stamp,
], { encoding: 'utf8' });

describe('event-ical CLI', () => {
  it('終日と UTC の予定を標準出力に書き出す', () => {
    const result = run('2026-11-10T00:00:00Z');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('DTEND;VALUE=DATE:20261116\r\n');
    expect(result.stdout).toContain('DTSTART:20261115T010000Z\r\n');
    expect(result.stdout).toContain('LOCATION:市民ホール\\; 北入口\r\n');
  });

  it('不正な出力日時では ICS を出さずに失敗する', () => {
    const result = run('2026-11-10');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('stamp');
    expect(result.stdout).toBe('');
  });
});
