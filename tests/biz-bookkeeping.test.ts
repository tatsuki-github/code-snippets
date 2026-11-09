import { describe, expect, it } from 'vitest';
import { dedupeLines, normalizeText, suggestJournal, trialBalance, type Accounts, type Line, type Rule } from '../scripts/catalog/biz-library/bookkeeping';

const accounts: Accounts = {
  bank: { name: '普通預金', type: 'asset' }, travel: { name: '旅費交通費', type: 'expense' }, comm: { name: '通信費', type: 'expense' }, sales: { name: '売上高', type: 'revenue' },
  loan: { name: '借入金', type: 'liability' }, suspense_payment: { name: '仮払金', type: 'asset' }, suspense_receipt: { name: '仮受金', type: 'liability' },
};
const rules: Rule[] = [
  { id: 'jr', contains: ['JR', 'スイカ'], account: 'travel', direction: 'out' },
  { id: 'docomo', contains: ['NTTドコモ', 'ドコモ'], account: 'comm' },
  { id: 'sales', contains: ['テスト商事'], account: 'sales', direction: 'in' },
  { id: 'big', regex: '^振込', account: 'loan', direction: 'in', minAmount: 1_000_000 },
];
const out = (description: string, amount = -1000, date = '2026-11-02'): Line => ({ date, description, amount });

describe('normalizeText', () => {
  it('半角カナ・全角英数・大文字小文字・空白・法人格の略記をそろえる', () => {
    expect(normalizeText('ｽｲｶ　ﾁｬｰｼﾞ')).toBe('スイカ チャージ');
    expect(normalizeText('ＪＲ東日本')).toBe('jr東日本');
    expect(normalizeText('ｶ)ﾃｽﾄ')).toBe('カ)テスト');
    expect(normalizeText('(株)テスト商事')).toBe('テスト商事');
    expect(normalizeText('㈱テスト商事  御中')).toBe('テスト商事 御中');
    expect(normalizeText('  A   B  ')).toBe('a b');
  });
});

describe('suggestJournal', () => {
  it('出金は 借方=科目・貸方=預金、入金は 借方=預金・貸方=科目。表記ゆれ(半角カナ)でも当たる', () => {
    const a = suggestJournal(out('ｽｲｶ ﾁｬｰｼﾞ', -3000), rules, { bank: 'bank' });
    expect(a).toMatchObject({ debit: { account: 'travel', amount: 3000 }, credit: { account: 'bank', amount: 3000 }, ruleId: 'jr', needsReview: false });
    const b = suggestJournal({ date: '2026-11-05', description: 'ﾌﾘｺﾐ ｶ)ﾃｽﾄｼｮｳｼﾞ'.replace('ﾃｽﾄｼｮｳｼﾞ', 'テスト商事'), amount: 220000 }, rules, { bank: 'bank' });
    expect(b).toMatchObject({ debit: { account: 'bank', amount: 220000 }, credit: { account: 'sales', amount: 220000 }, ruleId: 'sales' });
  });
  it('どのルールにも当たらなければ仮払金/仮受金にして要確認', () => {
    expect(suggestJournal(out('不明な支払い'), rules, { bank: 'bank' })).toMatchObject({ debit: { account: 'suspense_payment' }, ruleId: null, needsReview: true });
    expect(suggestJournal({ date: '2026-11-02', description: '不明な入金', amount: 500 }, rules, { bank: 'bank' })).toMatchObject({ credit: { account: 'suspense_receipt' }, needsReview: true });
    expect(suggestJournal(out('x'), [], { bank: 'bank', suspense: { out: 'p', in: 'r' } }).debit.account).toBe('p');
  });
  it('方向・金額の条件。優先度の高いルール、同じなら具体的(長い)語、それも同じなら id 順', () => {
    // 方向が違うルールには当たらない(JR の入金は 出金用ルールに当たらない)
    expect(suggestJournal({ date: '2026-11-02', description: 'JR 払戻', amount: 500 }, rules, { bank: 'bank' }).ruleId).toBeNull();
    // 100 万円以上の「振込」は借入金(金額の条件)。未満は当たらない
    expect(suggestJournal({ date: '2026-11-02', description: '振込 銀行', amount: 2_000_000 }, rules, { bank: 'bank' }).ruleId).toBe('big');
    expect(suggestJournal({ date: '2026-11-02', description: '振込 銀行', amount: 999_999 }, rules, { bank: 'bank' }).ruleId).toBeNull();
    const rs: Rule[] = [{ id: 'a', contains: ['ドコモ'], account: 'comm' }, { id: 'b', contains: ['ドコモ ショップ'], account: 'travel' }, { id: 'c', contains: ['ドコモ'], account: 'sales', priority: 5 }];
    expect(suggestJournal(out('ドコモ ショップ 渋谷'), rs, { bank: 'bank' }).ruleId).toBe('c'); // 優先度
    expect(suggestJournal(out('ドコモ ショップ 渋谷'), rs.slice(0, 2), { bank: 'bank' }).ruleId).toBe('b'); // 具体的な語
    expect(suggestJournal(out('ドコモ 料金'), [rs[1]!, rs[0]!], { bank: 'bank' }).ruleId).toBe('a');
  });
  it('異常系: 金額 0・小数・日付', () => {
    expect(() => suggestJournal(out('x', 0), rules, { bank: 'bank' })).toThrow(RangeError);
    expect(() => suggestJournal(out('x', -1.5), rules, { bank: 'bank' })).toThrow(RangeError);
    expect(() => suggestJournal(out('x', -1, '2026/11/02'), rules, { bank: 'bank' })).toThrow(RangeError);
  });
});

describe('trialBalance', () => {
  it('勘定科目ごとの合計と残高(科目の区分で正常残高の側に)。貸借が一致する', () => {
    const entries = [
      suggestJournal({ date: '2026-11-02', description: 'テスト商事', amount: 220000 }, rules, { bank: 'bank' }),
      suggestJournal(out('ｽｲｶ', -3000), rules, { bank: 'bank' }),
      suggestJournal(out('不明', -1200), rules, { bank: 'bank' }),
    ];
    const t = trialBalance(entries, accounts);
    expect(t.balanced).toBe(true);
    expect(t.debitTotal).toBe(t.creditTotal);
    const by = Object.fromEntries(t.rows.map((r) => [r.account, r]));
    expect(by.bank).toMatchObject({ debit: 220000, credit: 4200, balance: 215800 });
    expect(by.sales).toMatchObject({ credit: 220000, balance: 220000 });
    expect(by.travel).toMatchObject({ debit: 3000, balance: 3000 });
  });
  it('借方と貸方が合わない仕訳・未登録の科目は例外', () => {
    expect(() => trialBalance([{ debit: { account: 'bank', amount: 100 }, credit: { account: 'sales', amount: 99 } }], accounts)).toThrow('not balanced');
    expect(() => trialBalance([{ debit: { account: 'nope', amount: 100 }, credit: { account: 'sales', amount: 100 } }], accounts)).toThrow('unknown account');
    expect(trialBalance([], accounts)).toEqual({ rows: [], debitTotal: 0, creditTotal: 0, balanced: true });
  });
});

describe('dedupeLines', () => {
  it('残高つき: 残高まで同じものだけ重複。同じ日に同じ金額の支払いが 2 件あっても(残高が違うので)両方残る', () => {
    const a: Line = { date: '2026-11-02', description: 'コンビニ', amount: -500, balance: 9500 };
    const b: Line = { date: '2026-11-02', description: 'コンビニ', amount: -500, balance: 9000 };
    const r = dedupeLines([a], [a, b]);
    expect(r.duplicates).toEqual([a]);
    expect(r.fresh).toEqual([b]);
  });
  it('残高なし: 同じ内容の件数で突き合わせる(既存 1 件・新規 2 件なら新規は 1 件)', () => {
    const x = out('コンビニ', -500);
    const r = dedupeLines([x], [x, x]);
    expect(r.duplicates).toHaveLength(1);
    expect(r.fresh).toHaveLength(1);
    expect(dedupeLines([], [x, x]).fresh).toHaveLength(2);
    expect(dedupeLines([x, x], [x, x]).fresh).toHaveLength(0);
  });
  it('摘要の表記ゆれ(半角カナ/全角)は同じ明細として扱う。取り込み内の完全な重複(残高つき)は 1 件に', () => {
    expect(dedupeLines([out('ｽｲｶ')], [out('スイカ')]).duplicates).toHaveLength(1);
    const l: Line = { ...out('A'), balance: 1 };
    expect(dedupeLines([], [l, l])).toEqual({ fresh: [l], duplicates: [l] });
  });
});
