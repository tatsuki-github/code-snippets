import { buildHl7OriginalAck } from './hl7v2OriginalAck';

export function run(s: { message: string; ack: Parameters<typeof buildHl7OriginalAck>[1] }) {
  return { ack: buildHl7OriginalAck(s.message, s.ack) };
}
