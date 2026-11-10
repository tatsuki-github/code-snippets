/** UTF-8 の生バイトを改行で分割する。チャンク境界と文字境界は一致しなくてよい。 */
export async function* readNdjson(
  chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>, maxLineBytes = 1_048_576,
): AsyncGenerator<unknown> {
  if (!Number.isSafeInteger(maxLineBytes) || maxLineBytes < 1) throw new RangeError('Invalid NDJSON line limit');
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let buffer = new Uint8Array(Math.min(4096, maxLineBytes));
  let size = 0;
  let line = 1;
  function parse() {
    try {
      return JSON.parse(decoder.decode(buffer.subarray(0, size))) as unknown;
    } catch {
      throw new SyntaxError('Invalid NDJSON at line ' + line);
    }
  }
  for await (const chunk of chunks) {
    for (let start = 0; start < chunk.length;) {
      const newline = chunk.indexOf(10, start);
      const end = newline === -1 ? chunk.length : newline;
      const nextSize = size + end - start;
      if (nextSize > maxLineBytes) throw new RangeError('NDJSON line exceeds byte limit at line ' + line);
      if (nextSize > buffer.length) {
        const nextBuffer = new Uint8Array(Math.min(maxLineBytes, Math.max(nextSize, buffer.length * 2)));
        nextBuffer.set(buffer.subarray(0, size));
        buffer = nextBuffer;
      }
      buffer.set(chunk.subarray(start, end), size);
      size = nextSize;
      if (newline === -1) break;
      const value = parse();
      size = 0;
      line++;
      start = end + 1;
      yield value;
    }
  }
  if (size > 0) yield parse();
}
