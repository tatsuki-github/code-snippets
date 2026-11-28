import { useState } from "react";
import { EmojiPicker } from "./EmojiPicker";

export default function Demo() {
  const [text, setText] = useState("今日の練習 ");

  return (
    <div className="flex flex-wrap items-start gap-6">
      <EmojiPicker
        defaultRecent={["👍", "🏃", "🔥", "🎉"]}
        onEmojiSelect={(emoji) => setText((t) => t + emoji)}
      />
      <label className="flex w-64 flex-col gap-1 text-sm text-slate-600">
        入力欄
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          className="rounded-md border border-slate-300 p-2 text-base text-slate-800"
        />
        <span className="text-xs text-slate-400">
          「ねこ」「ラーメン」「medal」などで検索できます
        </span>
      </label>
    </div>
  );
}
