import { useState } from "react";
import { Countdown } from "./Countdown";

export default function Demo() {
  // 例: 今から 2 日 3 時間後に締め切り
  const [deadline] = useState(() => Date.now() + (2 * 24 + 3) * 3600_000);
  const [closed, setClosed] = useState(false);
  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-600">早割の申し込み締め切りまで</p>
      <Countdown target={deadline} onComplete={() => setClosed(true)} completedText="早割の受付は終了しました" />
      <button type="button" disabled={closed} className="rounded bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-40">
        申し込む
      </button>
    </div>
  );
}
