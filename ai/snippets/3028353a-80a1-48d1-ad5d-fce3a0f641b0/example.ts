import { evaluate, purgeBatch, requestDeadline, requestStatus, type Rule } from './retentionPolicy';

const rules: Rule[] = [
  { category: 'transaction', from: 'created', years: 7, onExpire: 'delete', legal: true },   // 取引記録: 作成から 7 年（法定）
  { category: 'profile', from: 'closed', days: 30, onExpire: 'anonymize' },                  // 会員情報: 解約から 30 日で匿名化
  { category: 'support', from: 'closed', years: 3, onExpire: 'anonymize' },                  // 問い合わせ: 完了から 3 年で匿名化
];
console.log(evaluate({ category: 'transaction', createdAt: '2020-01-15' }, '2026-11-09', rules)); // 2027-01-15 まで保存 → keep
console.log(evaluate({ category: 'transaction', createdAt: '2020-01-15' }, '2026-11-09', rules, { erasureRequested: true })); // 削除請求でも 法定保存のため retain_for_legal
console.log(evaluate({ category: 'profile', createdAt: '2024-01-01', closedAt: '2026-10-01' }, '2026-11-09', rules)); // 解約から 30 日を過ぎた → anonymize
console.log(purgeBatch([{ id: 't1', category: 'transaction', createdAt: '2019-05-01' }, { id: 't2', category: 'transaction', createdAt: '2025-05-01' }], '2026-11-09', rules).map((x) => x.record.id)); // ['t1']
const d = requestDeadline('2026-11-09'); console.log(d, requestStatus(d, '2026-12-05')); // 2026-12-09 { state: 'due_soon', daysLeft: 4 }
