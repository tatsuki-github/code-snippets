// 本物の Claude API で採点の品質を確認する（費用がかかる）。使い方: ANTHROPIC_API_KEY=... PRICE_INPUT_PER_MTOK=.. PRICE_OUTPUT_PER_MTOK=.. npm run eval
import { openDb } from '../src/db';
import { TextIndex } from '../src/lib/textSearch';
import { scoreTranscript, type ChunkMeta } from '../src/llm';
import { cases, evaluate, rubric, situation } from './scoring';

const db = openDb(':memory:', 'db');
db.exec("INSERT INTO users (email, password_hash) VALUES ('eval@example.com', 'x')");
const llm = { apiKey: process.env.ANTHROPIC_API_KEY ?? '', model: process.env.CLAUDE_MODEL ?? 'claude-sonnet-5-5', pricing: { inputPerMTok: Number(process.env.PRICE_INPUT_PER_MTOK), outputPerMTok: Number(process.env.PRICE_OUTPUT_PER_MTOK) }, dailyBudgetUsd: 5, monthlyBudgetUsd: 5 };
if (!llm.apiKey || !(llm.pricing.inputPerMTok > 0)) throw new Error('ANTHROPIC_API_KEY と PRICE_INPUT_PER_MTOK / PRICE_OUTPUT_PER_MTOK を指定してください');
const deps = { db, llm, now: () => new Date(), index: new TextIndex<ChunkMeta>() };
const summary = await evaluate((c) => {
  const turns = c.turns.map((t, idx) => ({ idx, ...t }));
  return scoreTranscript(deps, 1, 0, rubric, situation, turns);
});
for (const r of summary.results) console.log(r.passed ? 'PASS' : 'FAIL', r.name, r.failures.join(' / '), r.error ?? '');
console.log(`${summary.passed}/${summary.total}`);
process.exit(summary.passed === summary.total ? 0 : 1);
