import { parseTermsText, scheduleFor } from './billingTerms';

// 「20日締め翌月末払い」の取引先に、3/25 の取引を請求する
const terms = { ...parseTermsText('20日締め翌月末払い'), holiday: 'next' as const };
const s = scheduleFor('2026-03-25', terms, (d) => d === '2026-05-04'); // 祝日を渡す
console.log(s); // { closing: '2026-04-20', from: '2026-03-21', to: '2026-04-20', due: '2026-06-01' }（5/31 は日曜なので翌営業日へ）
