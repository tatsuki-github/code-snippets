/** RFC 5545 の iCalendar に書き出す単発イベント。日付は終日、UTC 日時は時刻指定として扱う。 */
export type IcalEvent = {
  uid: string;
  summary: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
};

const DATE = /^(?!0000)\d{4}-\d{2}-\d{2}$/;
const UTC = /^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const encoder = new TextEncoder();

function validateDate(value: string, field: string): 'date' | 'utc' {
  if (typeof value === 'string') {
    const allDay = DATE.test(value);
    if (allDay || UTC.test(value)) {
      const iso = allDay ? `${value}T00:00:00.000Z` : value.replace(/Z$/, '.000Z');
      const date = new Date(iso);
      if (Number.isFinite(date.getTime()) && date.toISOString() === iso) return allDay ? 'date' : 'utc';
    }
  }
  throw new RangeError(`${field} は実在する YYYY-MM-DD または YYYY-MM-DDTHH:mm:ssZ にしてください`);
}

function text(value: string, field: string): string {
  if (typeof value !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ud800-\udfff]/u.test(value)) {
    throw new TypeError(`${field} に使えない文字が含まれています`);
  }
  return value.replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[;,]/g, '\\$&');
}

function fold(line: string): string {
  let bytes = 0;
  let output = '';
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      output += '\r\n ';
      bytes = 1; // 継続行の先頭の空白も長さに含める
    }
    output += character;
    bytes += size;
  }
  return output;
}

/** end は排他的。UID と stamp は呼び出し側で管理する。UTC の日時は秒精度。 */
export function serializeIcalEvents(events: readonly IcalEvent[], stamp: string): string {
  if (!Array.isArray(events) || events.length === 0) throw new TypeError('イベントが 1 件以上必要です');
  if (validateDate(stamp, 'stamp') !== 'utc') throw new RangeError('stamp は UTC 日時にしてください');
  const compact = (value: string) => value.replace(/[-:]/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Code Snippets//Event Export//EN'];
  const uids = new Set<string>();
  for (const [index, event] of events.entries()) {
    if (typeof event?.uid !== 'string' || !event.uid.trim() || typeof event.summary !== 'string' || !event.summary.trim()) {
      throw new TypeError(`イベント ${index + 1} に uid と summary が必要です`);
    }
    const uid = text(event.uid, 'uid');
    if (uids.has(uid)) throw new SyntaxError(`イベント ${index + 1} の UID が重複しています`);
    uids.add(uid);
    const startKind = validateDate(event.start, 'start');
    if (validateDate(event.end, 'end') !== startKind || event.end <= event.start) {
      throw new RangeError(`イベント ${index + 1} の終了は開始と同じ形式で、開始より後にしてください`);
    }
    const dateParameter = startKind === 'date' ? ';VALUE=DATE' : '';
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${compact(stamp)}`,
      `DTSTART${dateParameter}:${compact(event.start)}`,
      `DTEND${dateParameter}:${compact(event.end)}`,
      `SUMMARY:${text(event.summary, 'summary')}`,
    );
    if (event.description !== undefined) lines.push(`DESCRIPTION:${text(event.description, 'description')}`);
    if (event.location !== undefined) lines.push(`LOCATION:${text(event.location, 'location')}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
