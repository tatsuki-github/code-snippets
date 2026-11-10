type Result = {
  ruleId: string; level?: string; partialFingerprints?: { primaryLocationLineHash?: string };
  locations?: { physicalLocation?: { artifactLocation?: { uri?: string; uriBaseId?: string } } }[];
};
type Sarif = { version: string; runs: { results: Result[] }[] };

export function findSarifRegressions(report: Sarif, baseline: ReadonlySet<string>) {
  if (report.version !== '2.1.0' || report.runs.length !== 1 || !Array.isArray(report.runs[0].results)) throw new TypeError('Invalid SARIF run');
  const regressions = [];
  for (const result of report.runs[0].results) {
    const level = result.level ?? 'warning';
    if (!['none', 'note', 'warning', 'error'].includes(level)) throw new TypeError('Invalid SARIF level');
    if (level === 'none' || level === 'note') continue;
    const location = result.locations?.[0]?.physicalLocation?.artifactLocation;
    const raw = location?.uri;
    const fingerprint = result.partialFingerprints?.primaryLocationLineHash;
    if (!result.ruleId || !fingerprint || typeof raw !== 'string' || !raw || location?.uriBaseId ||
        /[?#\\]|%(?:2f|5c)/i.test(raw)) throw new TypeError('Invalid SARIF result identity');
    const path = decodeURIComponent(raw);
    if (/[:%\\\u0000-\u001f\u007f]/.test(path) || path.split('/').some((part) => !part || part === '.' || part === '..')) {
      throw new TypeError('Unsafe SARIF source path');
    }
    const key = JSON.stringify([result.ruleId, path, fingerprint]);
    if (!baseline.has(key)) regressions.push({ key, rule: result.ruleId, path, level });
  }
  return { ok: regressions.length === 0, regressions };
}
