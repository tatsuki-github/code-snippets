import { describe, expect, it } from 'vitest';
import { evaluate, purgeBatch, requestDeadline, requestStatus, retainUntil, type Rule } from '../scripts/catalog/biz-library/retentionPolicy';

const rules: Rule[] = [
  { category: 'transaction', from: 'created', years: 7, onExpire: 'delete', legal: true },
  { category: 'profile', from: 'closed', days: 30, onExpire: 'anonymize' },
  { category: 'support', from: 'closed', years: 3, months: 6, onExpire: 'anonymize' },
  { category: 'log', from: 'lastUsed', months: 13, onExpire: 'delete' },
];

describe('retainUntil', () => {
  it('起点 + 年 + 月 + 日。月末は月末にそろえる。起点が無ければ期限なし', () => {
    expect(retainUntil({ category: 'transaction', createdAt: '2020-01-15' }, rules).until).toBe('2027-01-15');
    expect(retainUntil({ category: 'transaction', createdAt: '2020-02-29' }, rules).until).toBe('2027-02-28');
    expect(retainUntil({ category: 'support', createdAt: '2020-01-01', closedAt: '2026-08-31' }, rules).until).toBe('2030-02-28'); // 3 年 6 か月
    expect(retainUntil({ category: 'profile', createdAt: '2020-01-01', closedAt: '2026-10-01' }, rules).until).toBe('2026-10-31');
    expect(retainUntil({ category: 'profile', createdAt: '2020-01-01' }, rules).until).toBeNull();
    expect(retainUntil({ category: 'log', createdAt: '2025-01-01', lastUsedAt: '2025-11-30' }, rules).until).toBe('2026-12-30');
  });
  it('規則が無い種別・不正な規則・不正な日付は例外', () => {
    expect(() => retainUntil({ category: 'unknown', createdAt: '2020-01-01' }, rules)).toThrow(/規則がありません/);
    expect(() => retainUntil({ category: 'x', createdAt: '2020-01-01' }, [{ category: 'x', from: 'created', onExpire: 'delete' }])).toThrow(/0/);
    expect(() => retainUntil({ category: 'x', createdAt: '2020-01-01' }, [{ category: 'x', from: 'created', years: -1, onExpire: 'delete' }])).toThrow();
    expect(() => retainUntil({ category: 'transaction', createdAt: '2020-13-01' }, rules)).toThrow(/invalid date/);
  });
});

describe('evaluate', () => {
  const tx = { category: 'transaction', createdAt: '2020-01-15' };
  it('期限の当日まで保存、翌日から期限切れ(削除)', () => {
    expect(evaluate(tx, '2027-01-15', rules)).toEqual({ action: 'keep', until: '2027-01-15', reason: 'within_retention' });
    expect(evaluate(tx, '2027-01-16', rules)).toEqual({ action: 'delete', until: '2027-01-15', reason: 'expired' });
  });
  it('削除請求: 法定の保存義務があれば期限まで残す(処理を制限して期限で消す)。義務のない種別は匿名化・削除する', () => {
    expect(evaluate(tx, '2026-11-09', rules, { erasureRequested: true })).toEqual({ action: 'retain_for_legal', until: '2027-01-15', reason: 'legal_retention' });
    expect(evaluate({ category: 'support', createdAt: '2025-01-01', closedAt: '2026-05-01' }, '2026-11-09', rules, { erasureRequested: true })).toMatchObject({ action: 'anonymize', reason: 'erasure_request' });
    expect(evaluate({ category: 'log', createdAt: '2025-01-01', lastUsedAt: '2026-10-01' }, '2026-11-09', rules, { erasureRequested: true })).toMatchObject({ action: 'delete', reason: 'erasure_request' });
  });
  it('起点がまだ無い(解約前)データは保存。法定でない種別は削除請求で処理、法定の種別は残す', () => {
    const open = { category: 'profile', createdAt: '2024-01-01' };
    expect(evaluate(open, '2026-11-09', rules)).toEqual({ action: 'keep', until: null, reason: 'open' });
    expect(evaluate(open, '2026-11-09', rules, { erasureRequested: true })).toMatchObject({ action: 'anonymize', reason: 'erasure_request' });
    const legalOpen: Rule[] = [{ category: 'c', from: 'closed', years: 7, onExpire: 'delete', legal: true }];
    expect(evaluate({ category: 'c', createdAt: '2024-01-01' }, '2026-11-09', legalOpen, { erasureRequested: true })).toMatchObject({ action: 'keep', reason: 'open' });
  });
  it('法的な保全(訴訟・調査)中は、期限を過ぎても削除請求があっても残す', () => {
    expect(evaluate(tx, '2030-01-01', rules, { legalHold: true })).toEqual({ action: 'keep', until: '2027-01-15', reason: 'legal_hold' });
    expect(evaluate(tx, '2026-11-09', rules, { legalHold: true, erasureRequested: true }).action).toBe('keep');
  });
});

describe('purgeBatch', () => {
  it('期限を過ぎた対象だけ。期限の古い順、同じなら id 順、上限件数。保全中は除く', () => {
    const recs = [
      { id: 'b', category: 'transaction', createdAt: '2019-06-01' }, { id: 'a', category: 'transaction', createdAt: '2019-06-01' },
      { id: 'c', category: 'transaction', createdAt: '2018-01-01' }, { id: 'keep', category: 'transaction', createdAt: '2025-01-01' },
      { id: 'hold', category: 'transaction', createdAt: '2010-01-01', legalHold: true }, { id: 'p', category: 'profile', createdAt: '2020-01-01', closedAt: '2026-09-01' },
    ];
    const r = purgeBatch(recs, '2026-11-09', rules);
    expect(r.map((x) => [x.record.id, x.action])).toEqual([['c', 'delete'], ['a', 'delete'], ['b', 'delete'], ['p', 'anonymize']]);
    expect(purgeBatch(recs, '2026-11-09', rules, 2).map((x) => x.record.id)).toEqual(['c', 'a']);
    expect(() => purgeBatch(recs, '2026-11-09', rules, 0)).toThrow();
  });
});

describe('requestDeadline / requestStatus', () => {
  it('受付から 30 日(暦日)。営業日で数える場合は休日を飛ばす。境の日', () => {
    expect(requestDeadline('2026-11-09')).toBe('2026-12-09');
    expect(requestDeadline('2026-11-09', 5, (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()))).toBe('2026-11-16'); // 月→翌月曜
    expect(requestStatus('2026-12-09', '2026-12-02')).toEqual({ state: 'due_soon', daysLeft: 7 });
    expect(requestStatus('2026-12-09', '2026-12-01')).toEqual({ state: 'open', daysLeft: 8 });
    expect(requestStatus('2026-12-09', '2026-12-09')).toEqual({ state: 'due_soon', daysLeft: 0 });
    expect(requestStatus('2026-12-09', '2026-12-10')).toEqual({ state: 'overdue', daysLeft: -1 });
    expect(() => requestDeadline('2026-11-09', 0)).toThrow();
    expect(() => requestDeadline('2026-11-09', 3, () => false)).toThrow(/営業日/);
  });
});
