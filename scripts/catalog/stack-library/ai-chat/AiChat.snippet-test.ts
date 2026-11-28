// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { AiChat, formatChatError } from './AiChat';

afterEach(cleanup);

const sse = (chunks: unknown[]) => chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n';
const reply = (text: string, id = 'a1') =>
  sse([{ type: 'start', messageId: id }, { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: text }, { type: 'text-end', id: 't' }, { type: 'finish' }]);
const sseHeaders = { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' };

/** 要求を記録して、用意した応答を順に返す偽の fetch。 */
function fakeFetch(responses: ((init: RequestInit) => Response)[]) {
  const calls: { body: Record<string, unknown>; signal?: AbortSignal | null }[] = [];
  const f = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ body: JSON.parse(String(init?.body)), signal: init?.signal });
    const next = responses.shift();
    if (!next) throw new Error('想定外の要求');
    return next(init ?? {});
  }) as typeof fetch;
  return { f, calls };
}
const type = (text: string) => fireEvent.change(screen.getByLabelText('メッセージ'), { target: { value: text } });
const send = () => fireEvent.click(screen.getByRole('button', { name: '送信' }));

describe('AiChat', () => {
  it('送信すると利用者の発言と、ストリームで届いた応答を表示し、再生成で regenerate-message を送る', async () => {
    const { f, calls } = fakeFetch([() => new Response(reply('こんにちは！'), { headers: sseHeaders }), () => new Response(reply('別の答え', 'a2'), { headers: sseHeaders })]);
    render(createElement(AiChat, { fetch: f, chatId: 'c1' }));
    expect(screen.getByRole('button', { name: '送信' })).toHaveProperty('disabled', true);
    type('やあ');
    send();
    await screen.findByText('こんにちは！');
    expect(screen.getByText('やあ').getAttribute('data-role')).toBe('user');
    expect(calls[0]!.body).toMatchObject({ id: 'c1', trigger: 'submit-message', messages: [{ role: 'user', parts: [{ type: 'text', text: 'やあ' }] }] });
    expect((screen.getByLabelText('メッセージ') as HTMLTextAreaElement).value).toBe('');

    fireEvent.click(await screen.findByRole('button', { name: '再生成' }));
    await screen.findByText('別の答え');
    expect(calls[1]!.body).toMatchObject({ trigger: 'regenerate-message' });
    expect(screen.queryByText('こんにちは！')).toBeNull();
  });

  it('応答中は「停止」を出し、押すと要求を中断する', async () => {
    let enqueue!: (s: string) => void;
    const { f, calls } = fakeFetch([
      (init) => {
        const body = new ReadableStream<Uint8Array>({
          start(c) {
            enqueue = (s) => c.enqueue(new TextEncoder().encode(s));
            init.signal?.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')));
          },
        });
        return new Response(body, { headers: sseHeaders });
      },
    ]);
    render(createElement(AiChat, { fetch: f }));
    type('長い話');
    send();
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => enqueue(sse([{ type: 'start', messageId: 'a1' }, { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: '途中' }]).replace('data: [DONE]\n\n', '')));
    await screen.findByText('途中');
    fireEvent.click(screen.getByRole('button', { name: '停止' }));
    await waitFor(() => expect(calls[0]!.signal?.aborted).toBe(true));
    await screen.findByRole('button', { name: '送信' });
    expect(screen.queryByRole('alert')).toBeNull(); // 停止はエラーとして出さない
  });

  it('サーバーの 400（JSON）の message を表示し、文字数の上限を超えると送信できない', async () => {
    const { f } = fakeFetch([() => Response.json({ error: { code: 'too_many_messages', message: '会話が長すぎます（100 件まで）。' } }, { status: 400 })]);
    render(createElement(AiChat, { fetch: f, maxChars: 5 }));
    type('123456');
    expect(screen.getByRole('button', { name: '送信' })).toHaveProperty('disabled', true);
    expect(screen.getByLabelText('メッセージ').getAttribute('aria-invalid')).toBe('true');
    type('12345');
    send();
    expect((await screen.findByRole('alert')).textContent).toContain('会話が長すぎます（100 件まで）。');
    expect(screen.getByRole('button', { name: '再試行' })).toBeTruthy();
  });

  it('formatChatError は JSON・通信エラー・HTML を出し分ける', () => {
    expect(formatChatError(undefined)).toBeNull();
    expect(formatChatError(new Error('{"error":{"message":"ログインが必要です。"}}'))).toBe('ログインが必要です。');
    expect(formatChatError(new TypeError('Failed to fetch'))).toContain('通信できませんでした');
    expect(formatChatError(new Error('<html>502 Bad Gateway</html>'))).toBe('エラーが起きました。もう一度お試しください。');
    expect(formatChatError(new Error('混み合っています。'))).toBe('混み合っています。');
  });
});
