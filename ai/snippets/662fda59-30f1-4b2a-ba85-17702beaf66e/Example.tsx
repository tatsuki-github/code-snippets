import { useEffect, useRef, useState } from "react";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerVisibility,
} from "./MessageScroller";

type Msg = { id: string; role: "user" | "assistant"; text: string };

const history: Msg[] = Array.from({ length: 6 }, (_, i) => [
  {
    id: `q${i}`,
    role: "user" as const,
    text: `質問 ${i + 1}: 先月の経費精算の締め日は？`,
  },
  {
    id: `a${i}`,
    role: "assistant" as const,
    text: "毎月 5 営業日目です。申請は経費システムから行い、領収書の画像を添付してください。",
  },
]).flat();

function Toc({ messages }: { messages: Msg[] }) {
  const { scrollToMessage } = useMessageScroller();
  const { currentAnchorId } = useMessageScrollerVisibility();
  return (
    <nav
      aria-label="質問の一覧"
      className="flex gap-1 overflow-x-auto border-b border-slate-200 p-2"
    >
      {messages
        .filter((m) => m.role === "user")
        .map((m, i) => (
          <button
            key={m.id}
            type="button"
            aria-current={currentAnchorId === m.id || undefined}
            onClick={() =>
              scrollToMessage(m.id, { behavior: "smooth", focus: true })
            }
            className="shrink-0 rounded px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100 aria-[current]:bg-blue-50 aria-[current]:text-blue-700"
          >
            Q{i + 1}
          </button>
        ))}
    </nav>
  );
}

export default function Demo() {
  const [messages, setMessages] = useState<Msg[]>(history);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(
    () => () => void (timer.current && clearInterval(timer.current)),
    [],
  );
  const ask = () => {
    const n = Date.now().toString(36);
    const answer =
      "承知しました。規程を確認すると、出張の精算は帰着後 2 週間以内です。期限を過ぎた場合は上長の承認が必要です。";
    setMessages((m) => [
      ...m,
      { id: `q${n}`, role: "user", text: "出張の精算期限は？" },
      { id: `a${n}`, role: "assistant", text: "" },
    ]);
    let i = 0;
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => {
      i += 3;
      setMessages((m) =>
        m.map((x) =>
          x.id === `a${n}` ? { ...x, text: answer.slice(0, i) } : x,
        ),
      );
      if (i >= answer.length && timer.current) clearInterval(timer.current);
    }, 60);
  };
  return (
    <MessageScrollerProvider>
      <div className="flex h-96 max-w-lg flex-col rounded-xl border border-slate-200">
        <Toc messages={messages} />
        <MessageScroller className="flex-1">
          <MessageScrollerViewport className="px-4 py-3">
            <MessageScrollerContent>
              {messages.map((m) => (
                <MessageScrollerItem
                  key={m.id}
                  messageId={m.id}
                  scrollAnchor={m.role === "user"}
                  className={m.role === "user" ? "self-end" : "self-start"}
                >
                  <p
                    className={
                      m.role === "user"
                        ? "rounded-2xl bg-blue-600 px-3 py-2 text-sm text-white"
                        : "max-w-prose text-sm leading-relaxed text-slate-800"
                    }
                  >
                    {m.text || "…"}
                  </p>
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
        <div className="border-t border-slate-200 p-2">
          <button
            type="button"
            onClick={ask}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white"
          >
            質問を送る
          </button>
        </div>
      </div>
    </MessageScrollerProvider>
  );
}
