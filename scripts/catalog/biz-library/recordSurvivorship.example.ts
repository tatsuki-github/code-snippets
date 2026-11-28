import { mergeDuplicates } from './recordSurvivorship';

const merged = mergeDuplicates(
  [
    { id: 'crm-1', source: 'crm', updatedAt: '2026-03-01', data: { name: '山田 太郎', phone: '', address: '東京都千代田区1-1' } },
    { id: 'ec-9', source: 'ec', updatedAt: '2026-04-10', data: { name: '山田太郎', phone: '03-1234-5678', address: '東京都千代田区千代田1-1-1' } },
  ],
  { name: { priority: ['crm', 'ec'] }, address: 'longest', phone: 'firstNonEmpty' },
);
console.log(merged.data); // 名前は CRM 優先、住所は長い方、電話は空でない最初の値
console.log(merged.picked, merged.conflicts); // どのレコードから採ったか・食い違った項目（人の確認用）
