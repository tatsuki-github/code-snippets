/**
 * 使用例: app/api/chat/route.ts
 * chatRoute.ts を lib/ai/chatRoute.ts に、chatModel.ts（別スニペット）を lib/ai/chatModel.ts に置いた想定。
 *
 *   // app/api/chat/route.ts
 *   import { createChatHandler } from '@/lib/ai/chatRoute';
 *   import { getChatModel } from '@/lib/ai/chatModel';
 *   export const maxDuration = 60; // ルート ファイルで直接 export する（再エクスポート不可）
 *   export const POST = createChatHandler({ model: () => getChatModel().model, instructions: '...', authorize, onSave });
 *
 * 下は同じ内容を、このフォルダーだけで型検査できる形で書いたもの。
 */
import { createAnthropic } from '@ai-sdk/anthropic';
import type { UIMessage } from 'ai';
import { createChatHandler } from './chatRoute';

export const maxDuration = 60;

const anthropic = createAnthropic(); // ANTHROPIC_API_KEY を読む

// 例: セッションから利用者を取る（Auth.js なら const session = await auth()）
async function getSessionUser(_req: Request): Promise<{ userId: string; tenantId: string } | null> {
  return null;
}

// 例: 保存先（Drizzle / Prisma / Cosmos など）
const chatStore = {
  async save(_chatId: string, _userId: string, _messages: UIMessage[]) {},
};

export const POST = createChatHandler({
  model: () => anthropic('claude-sonnet-5-5'),
  instructions: (u) =>
    [
      'あなたは社内ヘルプデスクのアシスタント。日本語で簡潔に答える。',
      '分からないことは推測せず「分かりません」と答える。',
      `利用者のテナント: ${u.tenantId}`,
    ].join('\n'),
  authorize: getSessionUser,
  limits: { maxMessages: 80, maxMessageChars: 4_000, historyWindow: 20 },
  maxOutputTokens: 1_500,
  onSave: async ({ chatId, principal, messages, isAborted }) => {
    // 停止・切断でも途中までを保存する（再表示で続きを読めるように）
    await chatStore.save(chatId, principal.userId, messages);
    if (isAborted) console.info(`[chat] ${chatId} は途中で停止された`);
  },
});
