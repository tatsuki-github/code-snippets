import { useState } from "react";
import { VanishInput } from "./VanishInput";

export default function Demo() {
  const [sent, setSent] = useState<string[]>([]);
  return (
    <div className="space-y-4 p-6">
      <h3 className="text-center text-lg font-semibold text-slate-800">
        何でも聞いてください
      </h3>
      <VanishInput
        label="質問を入力"
        placeholders={[
          "今日の天気は？",
          "議事録を要約して",
          "来週の予定を教えて",
          "おすすめの本は？",
        ]}
        onSubmit={(v) => setSent((s) => [v, ...s].slice(0, 3))}
      />
      <ul className="text-center text-sm text-slate-500">
        {sent.map((s, i) => (
          <li key={`${i}-${s}`}>送信: {s}</li>
        ))}
      </ul>
    </div>
  );
}
