/**
 * ChatThread — AI チャット・問い合わせ用のメッセージ一覧と入力欄
 *
 * 設計参考: ChatGPT / Claude の会話画面, Vercel AI SDK の useChat 例
 * - 末尾付近を見ているときだけ新着（ストリーミングの追記を含む）に合わせて自動で下へスクロールする。
 *   上へ戻って読んでいる間は動かさず、「新しいメッセージ」ボタンを出す
 * - 入力欄は Enter で送信、Shift+Enter で改行、日本語入力の変換確定の Enter では送信しない。応答中は「停止」ボタン
 * - 送信失敗（status: "error"）のメッセージに再送ボタン。本文はテキストとして描画する（HTML は解釈しない）
 */

import { FormEvent, KeyboardEvent, ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  status?: "sending" | "error";
}

/** スクロール位置が末尾から threshold px 以内か */
export const isNearBottom = (el: { scrollTop: number; scrollHeight: number; clientHeight: number }, threshold = 48) =>
  el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;

interface ChatThreadProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  /** 応答の生成中（ストリーミング中） */
  streaming?: boolean;
  onStop?: () => void;
  onRetry?: (id: string) => void;
  /** 本文の描画を差し替える（Markdown 表示など）。既定はテキストのまま改行を保って表示 */
  renderContent?: (message: ChatMessage) => ReactNode;
  placeholder?: string;
  emptyState?: ReactNode;
  className?: string;
}

export function ChatThread({ messages, onSend, streaming = false, onStop, onRetry, renderContent, placeholder = "メッセージを入力（Shift+Enter で改行）", emptyState, className = "" }: ChatThreadProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const [draft, setDraft] = useState("");
  const [unseen, setUnseen] = useState(false);
  const last = messages[messages.length - 1];

  // 新着・追記のたびに、末尾に張り付いているときだけ下へ
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (stick.current) el.scrollTop = el.scrollHeight;
    else setUnseen(true);
  }, [messages.length, last?.content]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  useEffect(() => {
    if (!streaming) inputRef.current?.focus({ preventScroll: true });
  }, [streaming]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stick.current = isNearBottom(el);
    if (stick.current) setUnseen(false);
  };

  const toBottom = () => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    stick.current = true;
    setUnseen(false);
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || streaming) return;
    onSend(text);
    setDraft("");
    stick.current = true; // 自分の送信は必ず見えるように
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className={`relative flex h-[32rem] flex-col rounded-lg border border-slate-200 bg-white ${className}`}>
      <div ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-busy={streaming} className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (emptyState ?? <p className="mt-16 text-center text-sm text-slate-400">質問を入力してください</p>)}
        {messages.map((m) => {
          const mine = m.role === "user";
          if (m.role === "system")
            return (
              <p key={m.id} className="text-center text-xs text-slate-400">
                {m.content}
              </p>
            );
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${mine ? "rounded-br-sm bg-blue-600 text-white" : "rounded-bl-sm bg-slate-100 text-slate-900"} ${m.status === "sending" ? "opacity-60" : ""}`}>
                <span className="sr-only">{mine ? "あなた: " : "アシスタント: "}</span>
                {renderContent ? renderContent(m) : <p className="whitespace-pre-wrap break-words">{m.content}</p>}
                {m === last && streaming && m.role === "assistant" && <span aria-hidden className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-slate-400 align-middle" />}
                {m.status === "error" && (
                  <p className="mt-1 text-xs text-red-200">
                    送信できませんでした
                    {onRetry && (
                      <button type="button" onClick={() => onRetry(m.id)} className="ml-2 underline">
                        再送
                      </button>
                    )}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        {streaming && last?.role === "user" && <p className="text-xs text-slate-400">回答を作成中…</p>}
      </div>
      {unseen && (
        <button type="button" onClick={toBottom} className="absolute bottom-20 left-1/2 -translate-x-1/2 rounded-full bg-slate-900 px-3 py-1 text-xs text-white shadow">
          ↓ 新しいメッセージ
        </button>
      )}
      <form onSubmit={submit} className="flex items-end gap-2 border-t border-slate-200 p-3">
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label="メッセージ"
          className="max-h-40 flex-1 resize-none rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        {streaming && onStop ? (
          <button type="button" onClick={onStop} className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
            停止
          </button>
        ) : (
          <button type="submit" disabled={!draft.trim() || streaming} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">
            送信
          </button>
        )}
      </form>
    </div>
  );
}
