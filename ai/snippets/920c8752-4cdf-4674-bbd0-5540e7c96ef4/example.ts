import { batchProgress, buildBatches, collectResults, retryPlan, type BatchResult } from './messageBatches';

// 問い合わせ 3 件を一晩でまとめて分類する（バッチは料金が半分）
const tickets = [
  { id: 'T-001', body: '請求書が届きません' },
  { id: 'T-002', body: 'パスワードを忘れました' },
  { id: 'T/003 (再送)', body: '解約したい' }, // custom_id に使えない文字 → 安全な ID に置き換える
];

const { batches, idMap } = buildBatches(tickets, {
  id: (t) => t.id,
  params: (t) => ({ model: 'claude-haiku-5-5', max_tokens: 256, messages: [{ role: 'user', content: `次の問い合わせを 請求 / アカウント / 解約 のどれか 1 語で分類: ${t.body}` }] }),
});
console.log(batches.length, Object.keys(idMap)); // 1 ['T-001', 'T-002', 'T_003_-…']

// 本番は @anthropic-ai/sdk で:
//   const batch = await client.messages.batches.create({ requests: batches[0] });
//   … client.messages.batches.retrieve(batch.id) を数分おきに見て batchProgress(b).ended まで待つ
//   const collected = await collectResults(await client.messages.batches.results(batch.id), idMap);
console.log(batchProgress({ processing_status: 'in_progress', request_counts: { processing: 1, succeeded: 2, errored: 0, canceled: 0, expired: 0 } }));

const fakeResults: BatchResult[] = [
  { custom_id: 'T-002', result: { type: 'succeeded', message: { content: [{ type: 'text', text: 'アカウント' }], stop_reason: 'end_turn', usage: { input_tokens: 40, output_tokens: 3 } } } },
  { custom_id: 'T-001', result: { type: 'errored', error: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } } },
];
const collected = await collectResults(fakeResults, idMap);
console.log(collected.succeeded, collected.missing); // 結果は custom_id で元の ID に戻る。T/003 は結果なし
console.log(retryPlan(collected).retry); // ['T-001', 'T/003 (再送)'] → 次のバッチで再試行
