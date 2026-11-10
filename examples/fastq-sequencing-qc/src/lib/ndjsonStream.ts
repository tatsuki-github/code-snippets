type ByteChunks = AsyncIterable<Uint8Array> | Iterable<Uint8Array>;

async function* readLines(chunks: ByteChunks, maxLineBytes: number, format: string) {
  if (!Number.isSafeInteger(maxLineBytes) || maxLineBytes < 1) throw new RangeError('Invalid ' + format + ' line limit');
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let buffer = new Uint8Array(Math.min(4096, maxLineBytes));
  let size = 0;
  let line = 1;
  function decode() {
    try {
      return { line, text: decoder.decode(buffer.subarray(0, size)).replace(/\r$/, '') };
    } catch {
      throw new SyntaxError('Invalid ' + format + ' at line ' + line);
    }
  }
  for await (const chunk of chunks) {
    for (let start = 0; start < chunk.length;) {
      const newline = chunk.indexOf(10, start);
      const end = newline === -1 ? chunk.length : newline;
      const nextSize = size + end - start;
      if (nextSize > maxLineBytes) throw new RangeError(format + ' line exceeds byte limit at line ' + line);
      if (nextSize > buffer.length) {
        const nextBuffer = new Uint8Array(Math.min(maxLineBytes, Math.max(nextSize, buffer.length * 2)));
        nextBuffer.set(buffer.subarray(0, size));
        buffer = nextBuffer;
      }
      buffer.set(chunk.subarray(start, end), size);
      size = nextSize;
      if (newline === -1) break;
      const value = decode();
      size = 0;
      line++;
      start = end + 1;
      yield value;
    }
  }
  if (size > 0) yield decode();
}

/** 行番号付きの UTF-8 行を返す。LF/CRLF、分割文字、改行なしの末尾行に対応。BOM の扱いは呼び出し元で決める。 */
export function readUtf8Lines(chunks: ByteChunks, maxLineBytes = 1_048_576) {
  return readLines(chunks, maxLineBytes, 'UTF-8');
}

/** UTF-8 の生バイトを改行で分割して NDJSON を読む。 */
export async function* readNdjson(chunks: ByteChunks, maxLineBytes = 1_048_576): AsyncGenerator<unknown> {
  for await (const { line, text } of readLines(chunks, maxLineBytes, 'NDJSON')) {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new SyntaxError('Invalid NDJSON at line ' + line);
    }
    yield value;
  }
}
