/**
 * 使用例: ツール付きのチャット（バッチ／Server Action）と、問い合わせの自動分類。
 * ストリーミングの Route Handler で使うときは chatRoute.ts の createChatHandler に
 *   tools: createSupportTools(backend), toolsContext: (p) => toolsContextFor(p.user), activeTools: (p) => activeToolsFor(p.user), maxSteps: 5
 * を渡す（p は authorize が返した呼び出し元。p.user に ToolUser を入れておく）。
 */
import { createAnthropic } from '@ai-sdk/anthropic';
import { classifyInquiry, runToolChat, type SupportBackend, type ToolUser } from './chatTools';

const anthropic = createAnthropic();
const model = anthropic('claude-sonnet-5-5');

// 案件の DB / API につなぐ（ここではダミー）。tenantId での絞り込みを必ず行う。
const backend: SupportBackend = {
  async searchArticles({ tenantId: _t, query: _q, limit: _l }) {
    return [];
  },
  async createTicket({ tenantId: _t, createdBy: _c, title: _title }) {
    return { id: 'T-0001' };
  },
};

export async function answerWithTools(user: ToolUser, question: string, signal?: AbortSignal) {
  const r = await runToolChat({
    model,
    backend,
    user, // セッションから組み立てた値（roles は DB の権限から）
    instructions: '社内ヘルプデスクとして、必要ならナレッジを検索してから答える。起票は利用者が頼んだときだけ。',
    messages: [{ role: 'user', content: question }],
    maxSteps: 4,
    abortSignal: signal,
  });
  if (r.stoppedByLimit) console.warn('ツールの往復が上限に達した');
  return r.text;
}

export async function triage(inquiryText: string) {
  const r = await classifyInquiry(model, inquiryText, { abortSignal: AbortSignal.timeout(20_000) });
  // r は { category, urgency, summary, needsHuman } の型付きの値
  return r.needsHuman || r.urgency === 'high' ? { queue: 'human', ...r } : { queue: 'auto', ...r };
}
