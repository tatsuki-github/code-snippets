import { readSse } from './sse';

export async function replayChatSse(stream: ReadableStream<Uint8Array>, checkpoint: number) {
  if (!Number.isSafeInteger(checkpoint) || checkpoint < 0) throw new RangeError('Invalid chat cursor');
  let cursor = checkpoint, complete = false;
  let chars = 0;
  const fragments: string[] = [];
  for await (const event of readSse(stream, { maxEventChars: 16_384, dispatchOnEof: false })) {
    if (event.event === 'error') throw new Error('Chat stream reported an error');
    if (event.event !== 'delta' && event.event !== 'done') continue;
    const seq = Number(event.id);
    if (!/^[1-9]\d*$/.test(event.id ?? '') || !Number.isSafeInteger(seq)) throw new SyntaxError('Invalid chat event ID');
    if (seq <= checkpoint) continue;
    if (seq !== cursor + 1 || complete) throw new SyntaxError('Chat stream gap or duplicate');
    if (event.event === 'delta') {
      const body = JSON.parse(event.data) as { text?: unknown } | null;
      if (typeof body?.text !== 'string') throw new SyntaxError('Invalid chat delta');
      chars += body.text.length;
      if (fragments.length >= 2048 || chars > 100_000) throw new RangeError('Chat fragment limit exceeded');
      fragments.push(body.text);
    } else complete = true;
    cursor = seq;
  }
  return { cursor, text: fragments.join(''), complete };
}
