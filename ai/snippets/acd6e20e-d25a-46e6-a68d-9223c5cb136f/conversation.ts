/** Messages API が要求する会話形式（user 始まり・user/assistant 交互・空メッセージ無し）へ整える。DB に溜めた履歴や複数投稿をそのまま渡すと 400 になる問題を避ける。 */
export type Turn = { role: 'user' | 'assistant'; content: string };

export function normalizeConversation(turns: readonly Turn[]): Turn[] {
  const out: Turn[] = [];
  for (const t of turns) {
    const content = t.content.trim();
    if (!content) continue; // 空メッセージは API エラーになる
    const last = out[out.length - 1];
    if (last && last.role === t.role) last.content += `\n\n${content}`; // 同じ役割が続く場合は結合
    else out.push({ role: t.role, content });
  }
  while (out.length > 0 && out[0]!.role !== 'user') out.shift(); // 先頭は user
  return out;
}

/** 末尾が assistant の場合、そのまま渡すと「プレフィル」として扱われる。通常の応答生成では user で終わらせる。 */
export const endsWithUser = (turns: readonly Turn[]) => turns.length > 0 && turns[turns.length - 1]!.role === 'user';
