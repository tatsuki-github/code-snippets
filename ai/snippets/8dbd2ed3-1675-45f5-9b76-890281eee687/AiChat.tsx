'use client';
/**
 * AI チャットの画面（@ai-sdk/react 4 の useChat + ai 7 の DefaultChatTransport・Tailwind CSS）。
 * - 送信（Enter で送信・Shift+Enter で改行・IME 変換中の Enter は送らない）、停止（stop）、再生成（regenerate）、エラー表示と再試行。
 * - status（submitted / streaming / ready / error）で「考え中」「停止」ボタン・入力欄の無効化を切り替える。
 * - サーバー（chatRoute.ts）の 400 / 401 / 413 は { error: { message } } の JSON。その message を表示する。ストリーム中のエラーはサーバーが整形済みの文。
 * - 文字数の上限は画面でも数える（maxChars）。最終的な検証はサーバーで行う。
 * 前提: Tailwind CSS v4（または v3）。メッセージ本文は React のテキストとして描画する（HTML を解釈しない）。Markdown を描画するなら
 *       サニタイズ済みの描画ライブラリを使う。
 */
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';

export interface AiChatProps {
  /** Route Handler の URL（既定 /api/chat）。 */
  api?: string;
  /** 会話 ID（保存した会話を開くとき。変わると別の会話になる）。 */
  chatId?: string;
  /** 保存済みのメッセージ（サーバーで読み込んで渡す）。 */
  initialMessages?: UIMessage[];
  title?: string;
  placeholder?: string;
  /** 1 メッセージの文字数の上限（サーバーの maxMessageChars と合わせる、既定 8,000）。 */
  maxChars?: number;
  /** 要求に付けるヘッダー（CSRF トークンなど）。認証は Cookie のセッションを推奨。 */
  headers?: Record<string, string>;
  /** 応答の完了時（一覧の再読み込みなど）。 */
  onFinish?: (message: UIMessage) => void;
  /** テスト・独自の通信用。 */
  fetch?: typeof fetch;
  className?: string;
}

/** useChat の error を表示用の文にする。 */
export function formatChatError(error: Error | undefined): string | null {
  if (!error) return null;
  const msg = error.message ?? '';
  try {
    const j = JSON.parse(msg) as { error?: { message?: unknown } };
    if (typeof j?.error?.message === 'string') return j.error.message;
  } catch {
    /* JSON でなければ下で判定 */
  }
  if (error.name === 'TypeError' || /failed to fetch|network/i.test(msg)) return '通信できませんでした。接続を確認してもう一度お試しください。';
  // ストリーム中のエラーはサーバーの onError が整形した短い文。HTML（ゲートウェイのエラー画面など）や長文は出さない
  if (msg && msg.length <= 200 && !msg.trimStart().startsWith('<')) return msg;
  return 'エラーが起きました。もう一度お試しください。';
}

const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === 'text' ? p.text : '')).join('');

export function AiChat({ api = '/api/chat', chatId, initialMessages, title = 'AI アシスタント', placeholder = 'メッセージを入力（Shift+Enter で改行）', maxChars = 8_000, headers, onFinish, fetch: fetchImpl, className = '' }: AiChatProps) {
  const transport = useMemo(() => new DefaultChatTransport<UIMessage>({ api, headers, fetch: fetchImpl }), [api, headers, fetchImpl]);
  const { messages, sendMessage, stop, regenerate, status, error, clearError } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    onFinish: ({ message }) => onFinish?.(message),
  });
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const busy = status === 'submitted' || status === 'streaming';
  const tooLong = input.length > maxChars;
  const canSend = !busy && input.trim().length > 0 && !tooLong;
  const errorText = formatChatError(error);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages, status]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    if (error) clearError();
    void sendMessage({ text: input.trim() });
    setInput('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // IME の変換確定の Enter（isComposing / keyCode 229）では送らない
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) submit(e);
  };
  const lastIsAssistant = messages.at(-1)?.role === 'assistant';

  return (
    <section className={`flex h-full min-h-[24rem] flex-col rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950 ${className}`} aria-label={title}>
      <header className="border-b border-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">{title}</header>

      <div className="flex-1 space-y-3 overflow-y-auto p-4" role="log" aria-live="polite" aria-busy={busy}>
        {messages.length === 0 && <p className="text-center text-sm text-gray-500">質問を入力してください。</p>}
        {messages.map((m) => (
          <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              data-role={m.role}
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                m.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100'
              }`}
            >
              {textOf(m)}
              {m.parts.some((p) => p.type.startsWith('tool-') && 'state' in p && p.state !== 'output-available' && p.state !== 'output-error') && (
                <span className="mt-1 block text-xs text-gray-500">ツールを実行中…</span>
              )}
            </div>
          </div>
        ))}
        {status === 'submitted' && (
          <div className="flex justify-start" aria-label="応答を待っています">
            <div className="rounded-2xl bg-gray-100 px-3 py-2 text-sm text-gray-500 dark:bg-gray-800">考え中…</div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {errorText && (
        <div role="alert" className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          <span>{errorText}</span>
          <button type="button" className="shrink-0 rounded px-2 py-1 text-xs font-medium underline" onClick={() => { clearError(); void regenerate(); }}>
            再試行
          </button>
        </div>
      )}

      <form onSubmit={submit} className="border-t border-gray-200 p-3 dark:border-gray-800">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          rows={2}
          aria-label="メッセージ"
          aria-invalid={tooLong}
          className="w-full resize-none rounded-md border border-gray-300 bg-white p-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className={`text-xs ${tooLong ? 'text-red-600' : 'text-gray-500'}`}>
            {input.length.toLocaleString('ja-JP')} / {maxChars.toLocaleString('ja-JP')}
          </span>
          <div className="flex gap-2">
            {busy ? (
              <button type="button" onClick={() => void stop()} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200">
                停止
              </button>
            ) : (
              lastIsAssistant && !error && (
                <button type="button" onClick={() => void regenerate()} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200">
                  再生成
                </button>
              )
            )}
            <button type="submit" disabled={!canSend} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              送信
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
