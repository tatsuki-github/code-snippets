/**
 * 使用例: app/chat/page.tsx（サーバー コンポーネント）から AiChat（クライアント）を置く。
 * AiChat.tsx は 'use client' 付き。保存済みの会話はサーバーで読み込み、initialMessages で渡す。
 * API は chatRoute.ts（app/api/chat/route.ts）。
 */
import type { UIMessage } from 'ai';
import { AiChat } from './AiChat';

async function loadMessages(_chatId: string): Promise<UIMessage[]> {
  return []; // DB から読み込む（本人の会話か確かめてから）
}

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const chatId = id ?? crypto.randomUUID();
  const initialMessages = id ? await loadMessages(id) : [];
  return (
    <main className="mx-auto flex h-dvh max-w-3xl flex-col p-4">
      <AiChat chatId={chatId} initialMessages={initialMessages} title="社内ヘルプデスク" maxChars={4_000} className="flex-1" />
    </main>
  );
}
