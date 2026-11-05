/** Max grapheme-ish units for concept labels drawn on the Canvas / NVL. */
export const MAX_CANVAS_LABEL_CHARS = 12;

const FILLER_SUFFIXES = ['について', 'に関する', 'における', 'をめぐる'] as const;

/**
 * Shorten a concept label for graph display (1 line, recognition not reading).
 * Formal name stays on the Inspector / used-concepts list.
 */
export function shortenConceptLabel(
  label: string,
  maxChars: number = MAX_CANVAS_LABEL_CHARS,
): string {
  const original = label.trim();
  if (!original) return '';

  let text = original.normalize('NFKC');

  for (const suffix of FILLER_SUFFIXES) {
    if (text.endsWith(suffix) && text.length > suffix.length) {
      text = text.slice(0, -suffix.length).trim();
    }
  }

  // Drop parenthetical asides only when other text remains
  const withoutParens = text.replace(/[（(][^）)]*[）)]/g, '').trim();
  if (withoutParens) {
    text = withoutParens.replace(/\s+/g, '');
  } else {
    text = original.replace(/\s+/g, '');
  }

  const chars = [...text];
  if (chars.length === 0) return '';
  if (chars.length <= maxChars) return text;
  return `${chars.slice(0, maxChars).join('')}…`;
}

/** Canvas / NVL caption for a concept (or pass-through for parents). */
export function conceptDisplayLabel(
  node: { type?: string; label: string },
  maxChars: number = MAX_CANVAS_LABEL_CHARS,
): string {
  if (node.type && node.type !== 'concept') return node.label.trim();
  return shortenConceptLabel(node.label, maxChars);
}
