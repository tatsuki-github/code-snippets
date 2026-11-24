import { normalizeDates } from './dateNormalize';

// 旧システムから移行する顧客の「契約日」列。書き方がばらばら
const column = ['2024/4/1', '令和6年4月1日', 'R6.4.1', 'H31.4.30', '平成三十一年四月三十日', '45383', '2024年4月1日(月)', '4/1', '2024-02-30', '?'];

for (const r of normalizeDates(column, { referenceDate: new Date(2024, 10, 1), preferPast: true })) {
  console.log(r.value.padEnd(16), '→', r.date ?? `（エラー: ${r.error}）`, r.warnings.join(' / '));
}
// 2024/4/1         → 2024-04-01
// 令和6年4月1日      → 2024-04-01
// 45383            → 2024-04-01  Excel の日付シリアル値として読みました
// 2024-02-30       → （エラー: 存在しない日付です: 2024-02-30）
