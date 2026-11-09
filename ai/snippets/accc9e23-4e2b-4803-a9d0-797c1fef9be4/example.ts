import { normalizeText, suggestJournal, trialBalance, type Accounts, type Rule } from './bookkeeping';

const accounts: Accounts = { bank: { name: '普通預金', type: 'asset' }, travel: { name: '旅費交通費', type: 'expense' }, sales: { name: '売上高', type: 'revenue' }, suspense_payment: { name: '仮払金', type: 'asset' }, suspense_receipt: { name: '仮受金', type: 'liability' } };
const rules: Rule[] = [{ id: 'jr', contains: ['JR', 'ｽｲｶ'], account: 'travel', direction: 'out' }, { id: 'sales', contains: ['振込 カ)テスト'], account: 'sales', direction: 'in' }];
console.log(normalizeText('ｶ)ﾃｽﾄ  ｼｮｳｼﾞ')); // 'テスト ショウジ' に近い形にそろう
const a = suggestJournal({ date: '2026-11-02', description: 'ｽｲｶ ﾁｬｰｼﾞ', amount: -3000 }, rules, { bank: 'bank' });
const b = suggestJournal({ date: '2026-11-03', description: '不明な支払い', amount: -1200 }, rules, { bank: 'bank' }); // 仮払金・要確認
console.log(a.debit.account, b.needsReview, trialBalance([a, b], accounts).balanced);
