type Rule = { field: string; required: boolean; minimum: number };
type Candidate = { value: string; confidence: number };

export function triageAiDocumentFields(rules: readonly Rule[], ocr: Record<string, Candidate>, text: Record<string, Candidate>) {
  const seen = new Set<string>();
  return rules.map(({ field, required, minimum }) => {
    if (!field || seen.has(field) || typeof required !== 'boolean' || !Number.isFinite(minimum) || minimum < 0 || minimum > 1) {
      throw new TypeError('Invalid extraction review policy');
    }
    seen.add(field);
    const candidates = [ocr, text].flatMap((source) => Object.hasOwn(source, field) ? [source[field]] : []);
    if (candidates.some((item) => !item || typeof item.value !== 'string' || !Number.isFinite(item.confidence) ||
        item.confidence < 0 || item.confidence > 1)) throw new TypeError('Invalid extraction candidate');
    const present = candidates.filter(({ value }) => value.trim());
    if (!present.length) return { field, decision: required ? 'missing' : 'omit' };
    if (new Set(present.map(({ value }) => value.trim())).size !== 1) return { field, decision: 'disagreement' };
    if (present.length < 2 || present.some(({ confidence }) => confidence < minimum)) return { field, decision: 'review' };
    return { field, decision: 'accept', value: present[0].value.trim() };
  });
}
