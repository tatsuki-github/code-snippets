import { verifyRagEvidenceSpans } from './ragEvidenceSpans';

export function run(s: { sources: Parameters<typeof verifyRagEvidenceSpans>[0]; cites: Parameters<typeof verifyRagEvidenceSpans>[1] }) {
  return verifyRagEvidenceSpans(s.sources, s.cites);
}
