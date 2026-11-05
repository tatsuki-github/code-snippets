export type AnswerSegment =
  | { kind: 'text'; text: string }
  | { kind: 'cite'; index: number; text: string };

/**
 * Split answer text on citation markers like [1], [2].
 * Index is 1-based as written in the answer.
 */
export function splitAnswerCitations(answer: string): AnswerSegment[] {
  const source = answer ?? '';
  if (!source) return [];
  const parts: AnswerSegment[] = [];
  const re = /\[(\d+)\]/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source)) != null) {
    if (match.index > last) {
      parts.push({ kind: 'text', text: source.slice(last, match.index) });
    }
    const index = Number.parseInt(match[1]!, 10);
    parts.push({ kind: 'cite', index, text: match[0]! });
    last = match.index + match[0]!.length;
  }
  if (last < source.length) {
    parts.push({ kind: 'text', text: source.slice(last) });
  }
  return parts;
}
