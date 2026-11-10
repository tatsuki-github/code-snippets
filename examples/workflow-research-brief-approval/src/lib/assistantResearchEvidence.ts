type Claim = { id: string; maxAge: number };
type Evidence = { claim: string; source: string; publishedAt: number; stance: 'supports' | 'contradicts' };

export function reviewResearchEvidence(claims: Claim[], evidence: Evidence[], asOf: number) {
  if (!Number.isSafeInteger(asOf)) throw new TypeError('Invalid review time');
  const byClaim = new Map<string, Evidence[]>();
  for (const item of evidence) {
    if (!item.source || !Number.isSafeInteger(item.publishedAt) ||
        !['supports', 'contradicts'].includes(item.stance)) throw new TypeError('Invalid evidence');
    const group = byClaim.get(item.claim) ?? [];
    group.push(item);
    byClaim.set(item.claim, group);
  }
  return claims.map(({ id, maxAge }) => {
    if (!id || !Number.isSafeInteger(maxAge) || maxAge < 0) throw new TypeError('Invalid freshness window');
    const current = (byClaim.get(id) ?? []).filter(({ publishedAt }) => publishedAt <= asOf && asOf - publishedAt <= maxAge);
    const supported = current.some((item) => item.stance === 'supports');
    const contradicted = current.some((item) => item.stance === 'contradicts');
    const status = contradicted ? (supported ? 'conflict' : 'contradicted') : (supported ? 'supported' : 'missing');
    return { id, status, sources: [...new Set(current.map((item) => item.source))].sort() };
  });
}
