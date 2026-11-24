import { useEffect, useRef, useState } from "react";
import { ChatThread, type ChatMessage } from "./ChatThread";

// 応答はダミー。実際は fetch の ReadableStream などで追記する
const reply = "経費精算の締め日は毎月 25 日です。\n25 日を過ぎた申請は翌月の処理になります。";

export default function Demo() {
  const [messages, setMessages] = useState<ChatMessage[]>([{ id: "s", role: "system", content: "社内規程について質問できます" }]);
  const [streaming, setStreaming] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => () => clearInterval(timer.current), []);

  const stop = () => {
    clearInterval(timer.current);
    setStreaming(false);
  };

  const send = (text: string) => {
    const id = String(Date.now());
    setMessages((m) => [...m, { id: `${id}-u`, role: "user", content: text }, { id: `${id}-a`, role: "assistant", content: "" }]);
    setStreaming(true);
    let i = 0;
    timer.current = setInterval(() => {
      i += 2;
      setMessages((m) => m.map((x) => (x.id === `${id}-a` ? { ...x, content: reply.slice(0, i) } : x)));
      if (i >= reply.length) stop();
    }, 40);
  };

  return <ChatThread messages={messages} onSend={send} streaming={streaming} onStop={stop} className="max-w-xl" />;
}
