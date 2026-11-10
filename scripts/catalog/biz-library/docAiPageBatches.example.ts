import { batchAiDocumentPages } from './docAiPageBatches';

export function run(s: { pages: Parameters<typeof batchAiDocumentPages>[0]; budget: Parameters<typeof batchAiDocumentPages>[1] }) {
  return batchAiDocumentPages(s.pages, s.budget);
}
