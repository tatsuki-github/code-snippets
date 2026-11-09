import { describe, expect, it } from 'vitest';
import { serializeIcalEvents } from '../scripts/catalog/biz-library/eventIcal';

const stamp = '2026-11-10T00:00:00Z';
const event = { uid: 'demo@example.com', summary: '催し', start: '2026-11-14', end: '2026-11-16' };

describe('serializeIcalEvents', () => {
  it('終日と UTC を分け、終了日を翌日にずらさない', () => {
    const ics = serializeIcalEvents([
      event,
      { ...event, uid: 'timed@example.com', start: '2026-11-14T03:00:00Z', end: '2026-11-14T04:00:00Z' },
    ], stamp);
    expect(ics).toContain('DTSTAMP:20261110T000000Z\r\nDTSTART;VALUE=DATE:20261114\r\nDTEND;VALUE=DATE:20261116\r\n');
    expect(ics).toContain('DTSTART:20261114T030000Z\r\nDTEND:20261114T040000Z\r\n');
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]+\r\nEND:VCALENDAR\r\n$/);
  });

  it('UTF-8 の文字を壊さず折り返し、改行や区切り文字をエスケープする', () => {
    const summary = 'あ'.repeat(23) + '📅'.repeat(19);
    const ics = serializeIcalEvents([{ ...event, summary, description: '行1\r\nBEGIN:VEVENT;場所,会場\\入口' }], stamp);
    expect(ics).toContain('\r\n ');
    for (const line of ics.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    const unfolded = ics.replaceAll('\r\n ', '');
    expect(unfolded).toContain(`SUMMARY:${summary}\r\n`);
    expect(unfolded).toContain('DESCRIPTION:行1\\nBEGIN:VEVENT\\;場所\\,会場\\\\入口\r\n');
    expect(unfolded.match(/\r\nBEGIN:VEVENT\r\n/g)).toHaveLength(1);
  });

  it.each([
    [{ start: '2026-02-29' }, /実在する/],
    [{ start: '2026-11-14T24:00:00Z' }, /実在する/],
    [{ end: '2026-11-14' }, /開始より後/],
    [{ end: '2026-11-16T00:00:00Z' }, /同じ形式/],
    [{ location: '会場\0' }, /使えない文字/],
    [{ summary: '' }, /summary/],
  ])('不正なイベントを拒否する %#', (change, error) => {
    expect(() => serializeIcalEvents([{ ...event, ...change }], stamp)).toThrow(error);
  });

  it('重複 UID と不正な DTSTAMP を拒否する', () => {
    expect(() => serializeIcalEvents([event, event], stamp)).toThrow(/UID が重複/);
    expect(() => serializeIcalEvents([event], '2026-11-10')).toThrow(/UTC/);
    expect(() => serializeIcalEvents([], stamp)).toThrow(/1 件以上/);
  });
});
