import { sendRequest, ClaudeApiError, type ClaudeClientOptions, type ClaudeRequest, type Usage } from './claudeClient';
import { readSse } from './sse';

/** Claude のストリーミング応答を、テキスト差分の非同期イテレーターとして取り出す。完了時に usage と stop_reason を返す。 */
export type StreamResult = { text: string; stopReason: string | null; usage: Usage };

export async function* streamClaude(request: ClaudeRequest, options: ClaudeClientOptions): AsyncGenerator<string, StreamResult> {
  const res = await sendRequest({ ...request, stream: true }, options);
  if (!res.body) throw new ClaudeApiError(0, 'stream_error', 'response has no body');
  let text = '';
  let stopReason: string | null = null;
  const usage: Usage = { input_tokens: 0, output_tokens: 0 };
  for await (const msg of readSse(res.body)) {
    let ev: { type?: string; message?: { usage?: Usage }; delta?: { type?: string; text?: string; stop_reason?: string | null }; usage?: Partial<Usage>; error?: { type?: string; message?: string } };
    try {
      ev = JSON.parse(msg.data);
    } catch {
      continue;
    }
    if (ev.type === 'message_start' && ev.message?.usage) Object.assign(usage, ev.message.usage);
    else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && ev.delta.text) {
      text += ev.delta.text;
      yield ev.delta.text;
    } else if (ev.type === 'message_delta') {
      if (ev.delta?.stop_reason !== undefined) stopReason = ev.delta.stop_reason;
      if (ev.usage) Object.assign(usage, ev.usage);
    } else if (ev.type === 'error') {
      // 200 で開始した後の途中エラー（overloaded_error など）
      throw new ClaudeApiError(200, ev.error?.type ?? 'stream_error', ev.error?.message ?? 'stream error', undefined, ev.error?.type === 'overloaded_error');
    }
  }
  return { text, stopReason, usage };
}
