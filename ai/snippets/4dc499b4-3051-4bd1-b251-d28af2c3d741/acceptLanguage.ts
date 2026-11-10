const languageRange = /^(?:[a-z]{1,8}(?:-[a-z0-9]{1,8})*)$/i;

export function selectAcceptLanguage(header: string | null, supported: readonly string[]): string | null {
  if (supported.some((tag) => !languageRange.test(tag))) throw new TypeError('Invalid supported language tag');
  if (header === null || !header.trim()) return supported[0] ?? null;
  if (header.length > 4096) return null;
  const ranges = header.split(',').flatMap((value, order) => {
    const match = /^(\*|[a-z]{1,8}(?:-[a-z0-9]{1,8})*)(?:\s*;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i.exec(value.trim());
    if (!match) return [];
    const tag = match[1].toLowerCase();
    return [{ tag, q: Number(match[2] ?? '1'), order, specificity: tag === '*' ? 0 : tag.split('-').length }];
  }).sort((a, b) => b.specificity - a.specificity || a.order - b.order);

  const candidates = supported.flatMap((language) => {
    const tag = language.toLowerCase();
    const range = ranges.find((entry) => entry.tag === '*' || tag === entry.tag || tag.startsWith(entry.tag + '-'));
    return range && range.q > 0 ? [{ language, q: range.q, order: range.order }] : [];
  });
  candidates.sort((a, b) => b.q - a.q || a.order - b.order);
  return candidates[0]?.language ?? null;
}
