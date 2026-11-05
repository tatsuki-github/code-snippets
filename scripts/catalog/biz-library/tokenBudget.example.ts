import { estimateTokens, trimHistory, truncateMiddle } from './tokenBudget';

console.log(estimateTokens('Hello world'), estimateTokens('こんにちは世界'));
const history = Array.from({ length: 50 }, (_, i) => ({ role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant', content: `メッセージ${i}`.repeat(50) }));
console.log(trimHistory(history, 2000, { keepFirst: true }).length);
console.log(truncateMiddle('x'.repeat(10_000), 200).length);
