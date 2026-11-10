/** RAG・要約向けのテキスト分割: 段落 → 文（。！？.!? 改行）の順に境界を探し、最大文字数とオーバーラップを守る。日本語対応。 */
export type Chunk = { text: string; start: number; end: number }; // start/end は元テキスト上の UTF-16 位置

export function chunkText(text: string, o: { maxChars?: number; overlap?: number } = {}): Chunk[] {
  const max = o.maxChars ?? 800;
  if (!Number.isInteger(max) || max < 10) throw new RangeError('maxChars must be an integer >= 10');
  const overlap = o.overlap ?? Math.min(100, Math.floor((max - 1) / 2));
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= max / 2) throw new RangeError('overlap must be an integer in [0, maxChars/2)');
  const chunks: Chunk[] = [];
  let start = 0;
  while (start < text.length) {
    while (start < text.length && /\s/.test(text[start]!)) start++;
    if (start >= text.length) break;
    let end = Math.min(text.length, start + max);
    if (end < text.length) end = findBoundary(text, start, end);
    // サロゲートペアの途中で切らない
    if (end < text.length && /[\ud800-\udbff]/.test(text[end - 1]!)) end--;
    const piece = text.slice(start, end).trimEnd();
    if (piece) chunks.push({ text: piece, start, end: start + piece.length });
    if (end >= text.length) break;
    let next = end - overlap;
    if (next <= start) next = end; // 進まない場合は強制的に前進
    if (/[\udc00-\udfff]/.test(text[next] ?? '')) next++;
    start = next;
  }
  return chunks;
}

/** [start, hardEnd] 内で最も後ろにある良い切れ目（段落 > 文末 > 空白）を返す。半分より手前しか無ければ強制分割。 */
function findBoundary(text: string, start: number, hardEnd: number): number {
  const min = start + Math.floor((hardEnd - start) / 2);
  const window = text.slice(min, hardEnd);
  const para = window.lastIndexOf('\n\n');
  if (para >= 0) return min + para + 2;
  let sentence = -1;
  for (const m of window.matchAll(/[。！？!?]+[」』）)]?|[.]\s|\n/g)) sentence = m.index! + m[0].length;
  if (sentence > 0) return min + sentence;
  const space = window.lastIndexOf(' ');
  if (space >= 0) return min + space + 1;
  return hardEnd;
}
