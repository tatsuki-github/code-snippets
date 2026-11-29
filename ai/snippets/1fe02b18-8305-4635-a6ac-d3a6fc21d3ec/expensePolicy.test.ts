import { describe, expect, it } from 'vitest';
import { ExpensePolicyError, checkExpenses, perDiem, type ExpenseLine, type ExpenseRule } from './expensePolicy';

const line = (id: string, category: string, amount: number, date = '2026-05-01', hasReceipt = true): ExpenseLine => ({ id, date, category, amount, hasReceipt });
const rules: ExpenseRule[] = [{ category: '食事', perItemLimit: 3_000, dailyLimit: 5_000 }, { category: 'タクシー', receiptRequiredOver: 3_000, approvalFrom: 50_000 }];

describe('expensePolicy', () => {
  it('規程の範囲内なら全額を支払い、理由なし', () => {
    const r = checkExpenses([line('a', '食事', 2_500)], rules);
    expect(r.results[0]).toEqual({ id: 'a', amount: 2_500, payable: 2_500, issues: [] });
    expect(r.flagged).toEqual([]);
  });
  it('1 件の上限を超えたら、上限までを支払う', () => {
    expect(checkExpenses([line('a', '食事', 4_000)], rules).results[0]).toMatchObject({ payable: 3_000, issues: ['over-item-limit'] });
  });
  it('1 日の上限は、同じ費目・同じ日の明細で累計して判定する（日付の順に処理し、残りまで支払う）', () => {
    const r = checkExpenses([line('m2', '食事', 3_000), line('m1', '食事', 2_500), line('m3', '食事', 3_000), line('n', '食事', 3_000, '2026-05-02')], rules);
    const by = Object.fromEntries(r.results.map((x) => [x.id, x]));
    expect(by.m1).toMatchObject({ payable: 2_500, issues: [] });
    expect(by.m2).toMatchObject({ payable: 2_500, issues: ['over-daily-limit'] });
    expect(by.m3).toMatchObject({ payable: 0, issues: ['over-daily-limit'] });
    expect(by.n).toMatchObject({ payable: 3_000, issues: [] }); // 翌日はまた別
  });
  it('両方の上限を超える場合は、理由を両方並べる。結果は入力の並び順で返す', () => {
    const r = checkExpenses([line('a', '食事', 3_000), line('b', '食事', 4_000)], rules);
    expect(r.results.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r.results[1]).toMatchObject({ payable: 2_000, issues: ['over-item-limit', 'over-daily-limit'] });
  });
  it('領収書: しきい値を「超える」金額で、領収書がなければ要確認（支払の額は変えない）', () => {
    expect(checkExpenses([line('a', 'タクシー', 3_000, '2026-05-01', false)], rules).results[0]!.issues).toEqual([]);
    expect(checkExpenses([line('a', 'タクシー', 3_001, '2026-05-01', false)], rules).results[0]).toMatchObject({ payable: 3_001, issues: ['receipt-required'] });
    expect(checkExpenses([line('a', 'タクシー', 3_001)], rules).results[0]!.issues).toEqual([]);
  });
  it('承認: 金額がしきい値以上なら承認が必要の印を付ける（ちょうどを含む）', () => {
    expect(checkExpenses([line('a', 'タクシー', 49_999)], rules).results[0]!.issues).toEqual([]);
    expect(checkExpenses([line('a', 'タクシー', 50_000)], rules).results[0]!.issues).toEqual(['approval-required']);
  });
  it('規程にない費目は支払 0 で要確認。合計と要確認の一覧を返す', () => {
    const r = checkExpenses([line('a', '食事', 1_000), line('b', '交際費', 9_999)], rules);
    expect(r.results[1]).toEqual({ id: 'b', amount: 9_999, payable: 0, issues: ['unknown-category'] });
    expect(r.totalPayable).toBe(1_000);
    expect(r.flagged).toEqual(['b']);
  });
  it('不正な規程・明細（費目の重複・負の金額・日付の形式・ID の重複）は拒否する', () => {
    expect(() => checkExpenses([], [rules[0]!, rules[0]!])).toThrow('重複');
    expect(() => checkExpenses([], [{ category: 'x', perItemLimit: -1 }])).toThrow(ExpensePolicyError);
    expect(() => checkExpenses([line('a', '食事', -1)], rules)).toThrow(ExpensePolicyError);
    expect(() => checkExpenses([line('a', '食事', 1, '5/1')], rules)).toThrow('YYYY-MM-DD');
    expect(() => checkExpenses([line('a', '食事', 1), line('a', '食事', 2)], rules)).toThrow('重複');
  });
  it('日当: 職位の日額 × 日数。表にない職位・不正な日数は拒否する', () => {
    const table = { 部長: 5_000, 一般: 3_000 };
    expect(perDiem(table, '一般', 3)).toBe(9_000);
    expect(perDiem(table, '部長', 0)).toBe(0);
    expect(() => perDiem(table, '役員', 1)).toThrow('職位');
    expect(() => perDiem(table, '一般', -1)).toThrow(ExpensePolicyError);
    expect(() => perDiem(table, '一般', 1.5)).toThrow(ExpensePolicyError);
    expect(() => perDiem(table, 'toString', 1)).toThrow('職位');
  });
});
