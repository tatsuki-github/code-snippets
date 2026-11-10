type Row = { id: string; locale: string; topic: string; passed: boolean };
type Rule = { locale: string; topic: string; minimumCases: number; minimumPassRate: number };

export function gateLlmEvalSlices(rows: readonly Row[], rules: readonly Rule[]) {
  if (!rules.length) throw new TypeError('Missing evaluation slice policy');
  const key = (x: { locale: string; topic: string }) => JSON.stringify([x.locale, x.topic]);
  const groups = new Map<string, { total: number; passed: number }>(), ids = new Set<string>();
  for (const row of rows) {
    if (!row.id || ids.has(row.id) || !row.locale || !row.topic || typeof row.passed !== 'boolean') throw new TypeError('Invalid slice result');
    ids.add(row.id);
    const identity = key(row);
    const count = groups.get(identity) ?? { total: 0, passed: 0 };
    count.total++;
    if (row.passed) count.passed++;
    groups.set(identity, count);
  }
  const seen = new Set<string>();
  const slices = rules.map((rule) => {
    const identity = key(rule);
    if (!rule.locale || !rule.topic || seen.has(identity) || !Number.isSafeInteger(rule.minimumCases) ||
        rule.minimumCases < 1 || !Number.isFinite(rule.minimumPassRate) || rule.minimumPassRate < 0 || rule.minimumPassRate > 1) {
      throw new TypeError('Invalid evaluation slice policy');
    }
    seen.add(identity);
    const { total, passed } = groups.get(identity) ?? { total: 0, passed: 0 };
    const rate = total ? passed / total : null;
    const status = total < rule.minimumCases ? 'insufficient' : rate! < rule.minimumPassRate ? 'failed' : 'passed';
    return { locale: rule.locale, topic: rule.topic, total, rate, status };
  });
  return { ok: slices.every(({ status }) => status === 'passed'), slices };
}
