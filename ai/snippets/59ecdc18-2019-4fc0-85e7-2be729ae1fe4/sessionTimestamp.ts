/** セッション一覧の「更新」表示・並び替え用。Sidebar の getSessionTimestamp と同じ優先順位。 */
export function getSessionTimestampMs(session: {
  _ts?: number;
  lastMessageTimestamp?: string;
}): number {
  if (session.lastMessageTimestamp) {
    const date = new Date(session.lastMessageTimestamp);
    if (!Number.isNaN(date.getTime())) {
      return date.getTime();
    }
  }
  return (session._ts ?? 0) * 1000;
}

export function formatSessionUpdatedAt(session: {
  _ts?: number;
  lastMessageTimestamp?: string;
}): string | null {
  const ms = getSessionTimestampMs(session);
  if (ms <= 0) {
    return null;
  }
  return `更新: ${new Date(ms).toLocaleString('ja-JP')}`;
}
