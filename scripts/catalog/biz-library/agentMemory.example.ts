import { callClaude, textOf } from './claudeClient';
import { compactHistory, renderMemory, selectFacts, upsertFact, type Fact } from './agentMemory';
import type { Turn } from './conversation';

const summarize = async (text: string) =>
  textOf(await callClaude({ model: 'claude-haiku-5-5', max_tokens: 800, messages: [{ role: 'user', content: `次の会話を、決定事項・利用者の要望・未解決の質問が残るように 300 字程度で要約してください。\n\n${text}` }] }, { apiKey: process.env.ANTHROPIC_API_KEY! }));

// 1) 履歴が長くなったら古い部分を要約に置き換える（要約は DB に保存し、次回は previousSummary として渡す）
let history: Turn[] = [/* DB から読んだ会話 */];
const compacted = await compactHistory(history, summarize, { maxTokens: 6000, keepLast: 6 });
history = compacted.turns;

// 2) 利用者ごとの「覚えておくこと」を質問に応じて選び、system に入れる
let facts: Fact[] = [];
facts = upsertFact(facts, '敬語ではなくカジュアルな口調を好む', { importance: 4 });
facts = upsertFact(facts, 'アレルギー: 卵', { importance: 5 });
const system = `あなたは料理アシスタントです。\n${renderMemory(selectFacts(facts, '今夜の献立を考えて', { budgetTokens: 300 }))}`;
console.log(system);
