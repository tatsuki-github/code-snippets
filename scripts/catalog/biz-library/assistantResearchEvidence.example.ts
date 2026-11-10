import { reviewResearchEvidence } from './assistantResearchEvidence';

export function run(s: { claims: Parameters<typeof reviewResearchEvidence>[0]; evidence: Parameters<typeof reviewResearchEvidence>[1]; asOf: number }) {
  return reviewResearchEvidence(s.claims, s.evidence, s.asOf);
}
