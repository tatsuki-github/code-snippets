import { replayChatSse } from './chatSseReplay';

export function run(s: { wire: string; checkpoint: number }) {
  const bytes = new TextEncoder().encode(s.wire);
  return replayChatSse(new ReadableStream({ start(c) {
    c.enqueue(bytes.subarray(0, 11));
    c.enqueue(bytes.subarray(11));
    c.close();
  } }), s.checkpoint);
}
