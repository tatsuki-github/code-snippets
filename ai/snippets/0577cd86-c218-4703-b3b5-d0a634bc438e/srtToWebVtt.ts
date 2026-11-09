/** プレーンテキストの SRT を、開始順に並べた WebVTT 字幕へ変換する。 */
export type SrtConversion = { vtt: string; cueCount: number; dropped: number; clipped: number };

const TIMESTAMP = '\\d{2,}:[0-5]\\d:[0-5]\\d,\\d{3}';
const TIMING = new RegExp(`^[ \\t]*(${TIMESTAMP})[ \\t]+-->[ \\t]+(${TIMESTAMP})[ \\t]*$`);
const BLANK = /^[ \t]*$/;
const CUE_ID = /^\d+$/;

function timestampMs(timestamp: string): number {
  const [hours, minutes, seconds, millis] = timestamp.split(/[:,]/).map(Number);
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
}

function formatTimestamp(ms: number): string {
  const hours = String(Math.floor(ms / 3_600_000)).padStart(2, '0');
  const minutes = String(Math.floor(ms / 60_000) % 60).padStart(2, '0');
  const seconds = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}.${String(ms % 1000).padStart(3, '0')}`;
}

/**
 * offsetMs は正で遅延、負で前倒し。0 ms 以前に終わる字幕は除外し、0 ms をまたぐ字幕は開始だけ 0 ms にする。
 * 入力は番号・時刻・本文のブロックを空行で区切った文字列。本文の装飾タグは文字として扱う。
 */
export function convertSrtToWebVtt(srt: string, offsetMs = 0): SrtConversion {
  if (!Number.isSafeInteger(offsetMs)) throw new RangeError('offsetMs は安全な整数にしてください');
  const lines = srt.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const ids = new Set<string>();
  const cues: { start: number; block: string }[] = [];
  let dropped = 0;
  let clipped = 0;
  let line = 0;

  while (line < lines.length) {
    if (BLANK.test(lines[line])) {
      line++;
      continue;
    }
    const idLine = line + 1;
    const id = lines[line++].trim();
    if (!CUE_ID.test(id)) throw new SyntaxError(`行 ${idLine}: 字幕番号が必要です`);
    if (ids.has(id)) throw new SyntaxError(`行 ${idLine}: 字幕番号 ${id} が重複しています`);
    ids.add(id);

    const timingLine = line + 1;
    const timing = TIMING.exec(lines[line++] ?? '');
    if (!timing) throw new SyntaxError(`行 ${timingLine}: 時刻の形式が不正です`);
    const start = timestampMs(timing[1]);
    const end = timestampMs(timing[2]);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start) {
      throw new SyntaxError(`行 ${timingLine}: 字幕の開始・終了時刻が不正です`);
    }

    const payloadStart = line;
    while (line < lines.length && !BLANK.test(lines[line])) {
      if (lines[line].includes('\0')) throw new SyntaxError(`行 ${line + 1}: 字幕本文に NUL 文字があります`);
      if (CUE_ID.test(lines[line].trim()) && TIMING.test(lines[line + 1] ?? '')) {
        throw new SyntaxError(`行 ${line + 1}: 字幕ブロックの前に空行が必要です`);
      }
      line++;
    }
    if (payloadStart === line) throw new SyntaxError(`行 ${payloadStart + 1}: 字幕本文が空です`);

    const shiftedStart = start + offsetMs;
    const shiftedEnd = end + offsetMs;
    if (!Number.isSafeInteger(shiftedStart) || !Number.isSafeInteger(shiftedEnd)) {
      throw new RangeError(`行 ${timingLine}: 調整後の時刻が範囲外です`);
    }
    if (shiftedEnd <= 0) {
      dropped++;
      continue;
    }
    if (shiftedStart < 0) clipped++;
    const outputStart = Math.max(0, shiftedStart);
    const payload = lines.slice(payloadStart, line).join('\n')
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    cues.push({
      start: outputStart,
      block: `${id}\n${formatTimestamp(outputStart)} --> ${formatTimestamp(shiftedEnd)}\n${payload}\n`,
    });
  }

  if (ids.size === 0) throw new SyntaxError('字幕がありません');
  cues.sort((a, b) => a.start - b.start);
  return { vtt: `WEBVTT\n\n${cues.map((cue) => cue.block).join('\n')}`, cueCount: cues.length, dropped, clipped };
}
