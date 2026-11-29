import { rerank } from './llmRerank';

const candidates = [
  { id: 'a', text: '返品の手順について' },
  { id: 'b', text: '送料の一覧表' },
  { id: 'c', text: '返品は到着から 30 日以内に受け付けます' },
];
// ask には Claude などの呼び出しを渡す（ここでは固定の応答）
const ask = async () => '[3, 1, 2]';
const r = await rerank('返品できる期間', candidates, ask, { topK: 2 });
console.log(r.ranked.map((c) => c.id), r.usedFallback); // [ 'c', 'a' ] false
