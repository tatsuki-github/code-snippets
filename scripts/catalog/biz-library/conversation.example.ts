import { endsWithUser, normalizeConversation } from './conversation';

const messages = normalizeConversation([
  { role: 'assistant', content: 'こんにちは' }, // 先頭の assistant は除去
  { role: 'user', content: '見積もりについて' },
  { role: 'user', content: '予算は 100 万円です' }, // 連続する user は結合
  { role: 'assistant', content: '   ' }, // 空は除去
]);
console.log(messages, endsWithUser(messages)); // [{ role: 'user', content: '見積もりについて\n\n予算は 100 万円です' }] true
