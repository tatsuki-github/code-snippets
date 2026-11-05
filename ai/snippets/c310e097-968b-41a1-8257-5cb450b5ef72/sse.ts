/** Server-Sent Events のパーサー。チャンク境界・CRLF・複数行 data・コメント行に対応。LLM のストリーミング応答や SSE API の読み取りに使う。 */
export type SseMessage = { event: string; data: string; id?: string };

/** 1 回の入力文字列を逐次パースするための状態保持パーサー。 */
export function createSseParser(onMessage: (m: SseMessage) => void) {
  let buffer = '';
  let event = '';
  let data: string[] = [];
  let id: string | undefined;
  const dispatch = () => {
    if (data.length > 0) onMessage({ event: event || 'message', data: data.join('\n'), id });
    event = '';
    data = [];
  };
  const processLine = (line: string) => {
    if (line === '') return dispatch();
    if (line.startsWith(':')) return;
    const i = line.indexOf(':');
    const field = i < 0 ? line : line.slice(0, i);
    let value = i < 0 ? '' : line.slice(i + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
    else if (field === 'id') id = value;
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      // 末尾の \r は、次のチャンクの先頭 \n と対（CRLF）かもしれないので保留する
      const hold = buffer.endsWith('\r') ? '\r' : '';
      if (hold) buffer = buffer.slice(0, -1);
      const lines = buffer.split(/\r\n|\n|\r/);
      buffer = (lines.pop() ?? '') + hold; // 末尾の未完結行も次のチャンクへ持ち越す
      lines.forEach(processLine);
    },
    end() {
      if (buffer.endsWith('\r')) buffer = buffer.slice(0, -1);
      if (buffer) processLine(buffer);
      buffer = '';
      dispatch();
    },
  };
}

/** fetch の response.body (ReadableStream) を SSE メッセージの非同期イテレーターにする。 */
export async function* readSse(stream: ReadableStream<Uint8Array>): AsyncGenerator<SseMessage> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const queue: SseMessage[] = [];
  const parser = createSseParser((m) => queue.push(m));
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
      while (queue.length) yield queue.shift()!;
    }
    parser.push(decoder.decode());
    parser.end();
    while (queue.length) yield queue.shift()!;
  } finally {
    reader.releaseLock();
  }
}
