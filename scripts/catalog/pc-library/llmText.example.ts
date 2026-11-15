import { estimateTokens, splitByTokens, summarizeLong, truncateToTokens, type LlmFn } from './llmText';

const doc = '長い議事録…'.repeat(5000);
console.log(estimateTokens(doc)); // 概算（±30%）。上限ぎりぎりに使わない
console.log(truncateToTokens(doc, 500)); // 予算に収まるように切る（行・文の区切りを優先）
console.log(splitByTokens(doc, 1000, { overlapTokens: 100 }).length); // 段落・文の区切りで分割（前のブロックの末尾を少し重ねる）

// LLM は関数で渡す（Anthropic・OpenAI・社内のゲートウェイなど、何でもよい）
const llm: LlmFn = async (prompt, { signal }) => {
  const res = await fetch('https://llm.example.com/v1/complete', { method: 'POST', body: JSON.stringify({ prompt }), signal });
  return ((await res.json()) as { text: string }).text;
};
const summary = await summarizeLong(doc, llm, { chunkTokens: 3000, concurrency: 3, onProgress: (p) => console.log(p.stage, p.done, '/', p.total) });
console.log(summary);
