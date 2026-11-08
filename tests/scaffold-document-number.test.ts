import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { formatNumber, issueNumber, nextSequence, parseNumber, periodKey, SEQUENCES_SQL } from '../scripts/catalog/scaffold-library/documentNumber';
import { transaction } from '../scripts/catalog/scaffold-library/sqliteDb';

const mk = () => { const db = new DatabaseSync(':memory:'); db.exec(SEQUENCES_SQL); return db; };
const F = { prefix: 'INV', period: 'month' as const };

describe('documentNumber', () => {
  it('連番: 1 から順に、プレフィックス・期間ごとに独立', () => {
    const db = mk();
    const d = new Date('2026-11-09T00:00:00Z');
    expect([1, 2, 3].map(() => issueNumber(db, F, d).number)).toEqual(['INV-202611-0001', 'INV-202611-0002', 'INV-202611-0003']);
    expect(issueNumber(db, { prefix: 'ORD', period: 'month' }, d).number).toBe('ORD-202611-0001');
    expect(issueNumber(db, { prefix: 'INV', period: 'year' }, d).number).toBe('INV-2026-0001');
    expect(issueNumber(db, { prefix: 'INV', period: 'none' }, d).number).toBe('INV-0001');
    expect(issueNumber(db, { prefix: 'INV', period: 'month' }, new Date('2026-12-01T00:00:00Z')).number).toBe('INV-202612-0001'); // 翌月は振り直し
    expect(issueNumber(db, F, d).seq).toBe(4);
  });
  it('JST で月を判定する(UTC の月末深夜は JST では翌月)', () => {
    const db = mk();
    expect(issueNumber(db, F, new Date('2026-10-31T14:59:59Z')).number).toBe('INV-202610-0001');
    expect(issueNumber(db, F, new Date('2026-10-31T15:00:00Z')).number).toBe('INV-202611-0001');
    expect(periodKey(new Date('2026-12-31T15:00:00Z'), 'year')).toBe('2027');
    expect(periodKey(new Date('2026-12-31T15:00:00Z'), 'year', 0)).toBe('2026');
    expect(periodKey(new Date(), 'none')).toBe('');
  });
  it('トランザクションが取り消されたら番号も戻る(欠番が出ない)', () => {
    const db = mk();
    const d = new Date('2026-11-09T00:00:00Z');
    issueNumber(db, F, d);
    expect(() => transaction(db, () => { issueNumber(db, F, d); throw new Error('登録に失敗'); })).toThrow('登録に失敗');
    expect(issueNumber(db, F, d).number).toBe('INV-202611-0002'); // 0002 は失われていない
  });
  it('width 超過でも番号は切れない。不正な入力は拒否', () => {
    expect(formatNumber({ prefix: 'A', period: 'none', width: 2 }, new Date(), 123)).toBe('A-123');
    for (const bad of [0, -1, 1.5, NaN]) expect(() => formatNumber(F, new Date(), bad)).toThrow(RangeError);
    for (const p of ['inv', '', '1A', 'A-B', 'A'.repeat(11), "A'--"]) expect(() => formatNumber({ prefix: p }, new Date(), 1)).toThrow(RangeError);
    expect(() => issueNumber(mk(), { prefix: 'bad prefix' }, new Date())).toThrow(RangeError);
  });
  it('nextSequence: 名前ごとに 1 から。ロールバックで戻る。名前の検証', () => {
    const db = mk();
    expect([nextSequence(db, 'sample'), nextSequence(db, 'sample'), nextSequence(db, 'other')]).toEqual([1, 2, 1]);
    expect(() => transaction(db, () => { nextSequence(db, 'sample'); throw new Error('x'); })).toThrow('x');
    expect(nextSequence(db, 'sample')).toBe(3);
    for (const bad of ['', 'a b', "a'; DROP TABLE sequences;--", 'x'.repeat(81)]) expect(() => nextSequence(db, bad), bad).toThrow(RangeError);
  });
  it('分解', () => {
    expect(parseNumber('INV-202611-0001')).toEqual({ prefix: 'INV', period: '202611', seq: 1 });
    expect(parseNumber('INV-2026-0012')).toEqual({ prefix: 'INV', period: '2026', seq: 12 });
    expect(parseNumber('INV-0001')).toEqual({ prefix: 'INV', period: '', seq: 1 });
    for (const bad of ['', 'inv-0001', 'INV-', 'INV-202611-', 'INV--1', 'INV-20261-0001', 'INV-202611-0001-9', ' INV-0001']) expect(parseNumber(bad), bad).toBeNull();
  });
});
