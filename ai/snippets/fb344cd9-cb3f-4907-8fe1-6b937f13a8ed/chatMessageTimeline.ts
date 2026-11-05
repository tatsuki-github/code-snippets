/**
 * チャット画面の「自分のメッセージ」タイムラインと、履歴アンカーへのジャンプ用。
 * DOM id は履歴インデックスと 1 対 1（{@link chatMessageAnchorId}）。
 */

export const CHAT_MESSAGE_ANCHOR_ID_PREFIX = 'message-anchor-' as const;

export function chatMessageAnchorId(historyIndex: number): string {
  return `${CHAT_MESSAGE_ANCHOR_ID_PREFIX}${historyIndex}`;
}

export type ChatHistoryTurnForTimeline = {
  message?: string | null;
  messageTimestamp?: string | null;
};

export type MessageTimelineItem = {
  index: number;
  anchorId: string;
  message: string;
  timestamp: string;
};

export function buildMessageTimelineItems(
  history: ReadonlyArray<ChatHistoryTurnForTimeline>,
): MessageTimelineItem[] {
  return history
    .map((chat, index) => ({
      index,
      anchorId: chatMessageAnchorId(index),
      message: (chat.message ?? '').trim(),
      timestamp: chat.messageTimestamp ?? '',
    }))
    .filter((item) => item.message.length > 0);
}

const ANCHOR_ID_INDEX_PATTERN = (() => {
  const escaped = CHAT_MESSAGE_ANCHOR_ID_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}(\\d+)$`);
})();

export function historyIndexFromMessageAnchorId(elementId: string): number | null {
  const m = elementId.match(ANCHOR_ID_INDEX_PATTERN);
  if (!m) return null;
  return Number.parseInt(m[1], 10);
}

export function scrollToMessageAnchorById(
  anchorId: string,
  getElementByIdImpl: (id: string) => HTMLElement | null = (id) => document.getElementById(id),
): void {
  const target = getElementByIdImpl(anchorId);
  target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
