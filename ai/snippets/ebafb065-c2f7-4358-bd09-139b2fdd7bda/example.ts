import { estimateCacheCost, findCacheBusters, planBreakpoints } from './promptCachePlan';

// 社内規程 Q&A: ツール定義 → 共通のシステムプロンプト → 規程の全文 → これまでの会話 → 今回の質問
const plan = planBreakpoints(
  [
    { id: 'tools', tokens: 1_200 },
    { id: 'system', tokens: 800, reuseBoundary: true },
    { id: 'policy-docs', tokens: 45_000, reuseBoundary: true },
    { id: 'history', tokens: 6_000 },
    { id: 'question', tokens: 150, volatile: true },
  ],
  'claude-opus-5-5',
);
console.log(plan.breakpoints); // ['system', 'policy-docs', 'history'] → 各区間の最後のブロックに cache_control: { type: 'ephemeral' }

// 規程の全文を 1 時間に 200 回使うときの入力費用
console.log(estimateCacheCost('claude-opus-5-5', 47_000, 200, { ttl: '5m' }));
// { withoutCache: 37.6, withCache: 2.1056, savings: 35.4944, breakEvenRequests: 2 }

// システムプロンプトに今日の日時が入っていると、毎回キャッシュが外れる
const system = `あなたは総務部のアシスタントです。現在時刻: 2026-11-24T09:15:02+09:00`;
console.log(findCacheBusters(system)); // [{ kind: 'datetime', match: '2026-11-24T09:15:02+09:00', ... }] → 質問の側へ移す
