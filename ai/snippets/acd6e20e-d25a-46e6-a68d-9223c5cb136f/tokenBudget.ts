/** トークン数の概算と、会話履歴・長文をトークン予算内に収める。概算は誤差が大きい（日本語は 1 文字≒1 トークン前後）。厳密な数が必要なら API の token counting を使う。 */
export function estimateTokens(text: string): number {
  let ascii = 0, wide = 0;
  for (const ch of text) (ch.charCodeAt(0) < 0x250 ? ascii++ : wide++);
  return Math.ceil(ascii / 4 + wide * 1.1);
}

export type ChatMessage = { role: 'user' | 'assistant'; content: string };
/** 先頭の 1 件（要件の説明など）と最新側を優先して残し、古い中間を削る。予算に収まらなければ最新の 1 件だけでも返す。 */
export function trimHistory(messages: readonly ChatMessage[], maxTokens: number, o: { keepFirst?: boolean } = {}): ChatMessage[] {
  const cost = (m: ChatMessage) => estimateTokens(m.content) + 4;
  if (messages.length === 0) return [];
  const first = o.keepFirst ? messages[0]! : null;
  let budget = maxTokens - (first ? cost(first) : 0);
  const tail: ChatMessage[] = [];
  for (let i = messages.length - 1; i >= (first ? 1 : 0); i--) {
    const c = cost(messages[i]!);
    if (c > budget && tail.length > 0) break;
    tail.unshift(messages[i]!);
    budget -= c;
  }
  const out = first ? [first, ...tail] : tail;
  // Messages API は user から始まる必要がある
  while (out.length > 1 && out[0]!.role !== 'user') out.shift();
  return out;
}

/** 長文を中央省略して maxChars に収める（先頭と末尾を残す）。ログやエラー出力の要約前処理に向く。 */
export function truncateMiddle(text: string, maxChars: number, marker = '\n…(中略)…\n'): string {
  const chars = [...text];
  if (chars.length <= maxChars) return text;
  const keep = Math.max(0, maxChars - [...marker].length);
  const head = Math.ceil(keep / 2);
  return chars.slice(0, head).join('') + marker + chars.slice(chars.length - (keep - head)).join('');
}
