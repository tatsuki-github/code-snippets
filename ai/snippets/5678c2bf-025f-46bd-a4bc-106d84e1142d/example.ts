import { verifyDocumentFieldEvidence } from './docFieldEvidence';

export function run(s: { pages: Parameters<typeof verifyDocumentFieldEvidence>[0]; proposed: Parameters<typeof verifyDocumentFieldEvidence>[1] }) {
  return verifyDocumentFieldEvidence(s.pages, s.proposed);
}
