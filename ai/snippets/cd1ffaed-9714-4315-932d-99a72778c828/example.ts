import { buildHandoffEvidence } from './handoffEvidencePacket';

export function run(s: { turns: Parameters<typeof buildHandoffEvidence>[0]; proposed: Parameters<typeof buildHandoffEvidence>[1] }) {
  return buildHandoffEvidence(s.turns, s.proposed);
}
