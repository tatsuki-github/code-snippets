import type { DatabaseSync } from 'node:sqlite';

/**
 * 請求書・注文・見積などの書類番号の採番（例: INV-202611-0001）。カウンター表を 1 文のアップサート（RETURNING）で進めるので、同時に採番しても重複せず、
 * 呼び出し元のトランザクションが取り消されれば番号も戻る（欠番が出ない。請求書など連番が求められる書類向け）。月・年ごとに番号を 0 から振り直せる。
 */
export const SEQUENCES_SQL = 'CREATE TABLE IF NOT EXISTS sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL)';

export type Period = 'month' | 'year' | 'none';
export type NumberFormat = { prefix: string; period?: Period; width?: number; /** 日付を暦の上で判定するタイムゾーンの UTC からの時間差（日本は 9）。 */ utcOffsetHours?: number };

/** 採番の単位を表すキー。JST の 2026-11-30 23:30 と UTC の同時刻で月が変わらないよう、時差を足してから年月を取る。 */
export function periodKey(date: Date, period: Period = 'month', utcOffsetHours = 9): string {
  const d = new Date(date.getTime() + utcOffsetHours * 3600_000);
  const y = String(d.getUTCFullYear()), m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return period === 'month' ? `${y}${m}` : period === 'year' ? y : '';
}
export function formatNumber(f: NumberFormat, date: Date, seq: number): string {
  if (!/^[A-Z][A-Z0-9]{0,9}$/.test(f.prefix)) throw new RangeError('prefix must be 1-10 uppercase alphanumerics');
  if (!Number.isSafeInteger(seq) || seq < 1) throw new RangeError('seq must be a positive integer');
  const key = periodKey(date, f.period, f.utcOffsetHours);
  return [f.prefix, key, String(seq).padStart(f.width ?? 4, '0')].filter(Boolean).join('-');
}

/** 名前つきの連番を 1 つ進めて返す（1 から）。検体 ID のように「接頭辞や年月を付けない素の連番」が欲しいとき用。呼び出し元のトランザクションが取り消されれば番号も戻る。 */
export function nextSequence(db: DatabaseSync, name: string): number {
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(name)) throw new RangeError('invalid sequence name');
  return (db.prepare('INSERT INTO sequences (name, next_value) VALUES (?, 2) ON CONFLICT (name) DO UPDATE SET next_value = next_value + 1 RETURNING next_value - 1 AS seq').get(name) as { seq: number }).seq;
}
/** 次の番号を 1 つ取る。トランザクション内で呼び、書類の登録と同じトランザクションで確定させること（失敗すれば番号も戻る）。 */
export function issueNumber(db: DatabaseSync, f: NumberFormat, date: Date): { number: string; seq: number } {
  const seq = nextSequence(db, [f.prefix, periodKey(date, f.period, f.utcOffsetHours)].filter(Boolean).join('-'));
  return { number: formatNumber(f, date, seq), seq };
}
/** 番号を分解する。形式が違えば null（取り込んだ番号の検証用）。 */
export function parseNumber(text: string): { prefix: string; period: string; seq: number } | null {
  const m = /^([A-Z][A-Z0-9]{0,9})(?:-(\d{4}|\d{6}))?-(\d{1,9})$/.exec(text);
  return m ? { prefix: m[1]!, period: m[2] ?? '', seq: Number(m[3]) } : null;
}
