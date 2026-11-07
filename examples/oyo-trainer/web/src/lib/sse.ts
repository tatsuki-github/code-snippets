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
  let finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      parser.push(decoder.decode(value, { stream: true }));
      while (queue.length) yield queue.shift()!;
    }
    parser.push(decoder.decode());
    parser.end();
    while (queue.length) yield queue.shift()!;
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined); // 途中で break / 例外になったら接続も閉じる
    reader.releaseLock();
  }
}

/**
 * サーバー側: メッセージの非同期イテレーターを SSE のレスポンスにする（fetch 形式のハンドラーからそのまま返せる）。
 * クライアントが切断したら cancel でイテレーターの return() を呼ぶので、上流（LLM への通信など）も止められる。
 * 途中でエラーになったら、内部の詳細を含めない error イベントを送って閉じる。
 */
export function sseResponse(events: AsyncIterable<SseMessage>, o: { onError?: (e: unknown) => void; errorMessage?: string; headers?: Record<string, string> } = {}): Response {
  const enc = new TextEncoder();
  const it = events[Symbol.asyncIterator]();
  const fmt = (m: SseMessage) => `${m.id ? `id: ${m.id.replace(/[\r\n]/g, '')}\n` : ''}event: ${m.event.replace(/[\r\n]/g, '')}\n${m.data.split(/\r\n|\r|\n/).map((l) => `data: ${l}`).join('\n')}\n\n`;
  const stream = new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      try {
        const r = await it.next();
        if (r.done) ctrl.close();
        else ctrl.enqueue(enc.encode(fmt(r.value)));
      } catch (e) {
        o.onError?.(e);
        ctrl.enqueue(enc.encode(fmt({ event: 'error', data: JSON.stringify({ code: 'stream_error', message: o.errorMessage ?? 'エラーが発生したため中断しました' }) })));
        ctrl.close();
      }
    },
    async cancel() {
      await it.return?.(undefined);
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no', ...o.headers } });
}
