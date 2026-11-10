/** Server-Sent Events のパーサー。チャンク境界・CRLF・複数行 data・コメント行に対応。LLM のストリーミング応答や SSE API の読み取りに使う。 */
export type SseMessage = { event: string; data: string; id?: string };
export type SseReadOptions = { maxEventChars?: number; dispatchOnEof?: boolean };

/** 1 回の入力文字列を逐次パースするための状態保持パーサー。 */
export function createSseParser(onMessage: (m: SseMessage) => void, {
  maxEventChars, dispatchOnEof = true,
}: SseReadOptions = {}) {
  if (maxEventChars !== undefined && (!Number.isSafeInteger(maxEventChars) || maxEventChars < 1)) {
    throw new RangeError('invalid SSE event limit');
  }
  const limit = maxEventChars ?? Infinity;
  let buffer = '';
  let event = '';
  let data: string[] = [];
  let dataChars = 0;
  let id: string | undefined;
  const dispatch = () => {
    if (data.length > 0) onMessage({ event: event || 'message', data: data.join('\n'), id });
    event = '';
    data = [];
    dataChars = 0;
  };
  const processLine = (line: string) => {
    if (line.length > limit) throw new RangeError('SSE line exceeds character limit');
    if (line === '') return dispatch();
    if (line.startsWith(':')) return;
    const i = line.indexOf(':');
    const field = i < 0 ? line : line.slice(0, i);
    let value = i < 0 ? '' : line.slice(i + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') {
      dataChars += value.length + (data.length ? 1 : 0);
      if (dataChars > limit) throw new RangeError('SSE event exceeds character limit');
      data.push(value);
    } else if (field === 'id' && !value.includes('\0')) id = value;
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
      if (buffer.length - hold.length > limit) throw new RangeError('SSE line exceeds character limit');
    },
    end() {
      const hadLineEnd = buffer.endsWith('\r');
      if (hadLineEnd) buffer = buffer.slice(0, -1);
      // 終端の CR が空行を完結させる場合は、厳密モードでもイベント境界になる。
      if (hadLineEnd && buffer === '') dispatch();
      if (!dispatchOnEof) {
        buffer = '';
        event = '';
        data = [];
        dataChars = 0;
        return;
      }
      if (buffer) processLine(buffer);
      buffer = '';
      dispatch();
    },
  };
}

/** fetch の response.body (ReadableStream) を SSE メッセージの非同期イテレーターにする。 */
export async function* readSse(stream: ReadableStream<Uint8Array>, options: SseReadOptions = {}): AsyncGenerator<SseMessage> {
  const decoder = new TextDecoder();
  const queue: SseMessage[] = [];
  const parser = createSseParser((m) => queue.push(m), options);
  const reader = stream.getReader();
  let finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      parser.push(decoder.decode(value, { stream: true }));
      yield* queue;
      queue.length = 0;
    }
    parser.push(decoder.decode());
    parser.end();
    yield* queue;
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
export function sseResponse(events: AsyncIterable<SseMessage>, o: {
  onError?: (e: unknown) => void; onCancel?: () => void; errorMessage?: string; headers?: Record<string, string>;
} = {}): Response {
  const enc = new TextEncoder();
  const it = events[Symbol.asyncIterator]();
  let cancelled = false;
  const fmt = (m: SseMessage) => `${m.id ? `id: ${m.id.replace(/[\r\n]/g, '')}\n` : ''}event: ${m.event.replace(/[\r\n]/g, '')}\n${m.data.split(/\r\n|\r|\n/).map((l) => `data: ${l}`).join('\n')}\n\n`;
  const stream = new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      try {
        const r = await it.next();
        if (cancelled) return;
        if (r.done) ctrl.close();
        else ctrl.enqueue(enc.encode(fmt(r.value)));
      } catch (e) {
        if (cancelled) return;
        o.onError?.(e);
        ctrl.enqueue(enc.encode(fmt({ event: 'error', data: JSON.stringify({ code: 'stream_error', message: o.errorMessage ?? 'エラーが発生したため中断しました' }) })));
        ctrl.close();
      }
    },
    async cancel() {
      cancelled = true;
      try { o.onCancel?.(); }
      finally { await it.return?.(undefined); }
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no', ...o.headers } });
}
