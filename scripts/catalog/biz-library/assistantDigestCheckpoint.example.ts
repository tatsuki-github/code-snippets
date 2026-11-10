import { prepareAssistantDigest } from './assistantDigestCheckpoint';

export function run(s: { scope: string; after: number; through: number; entries: Parameters<typeof prepareAssistantDigest>[3] }) {
  return prepareAssistantDigest(s.scope, s.after, s.through, s.entries);
}
