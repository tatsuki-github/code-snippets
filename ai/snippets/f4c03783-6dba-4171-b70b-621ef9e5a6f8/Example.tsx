import { useState } from "react";
import { useDraft } from "./useDraft";

export default function Demo() {
  const [text, setText] = useState("");
  const draft = useDraft<string>("contact-form", text, { isEmpty: (v) => v.trim() === "" });
  return (
    <form
      className="space-y-2 text-sm"
      onSubmit={(e) => { e.preventDefault(); draft.clear(); setText(""); }}
    >
      {draft.restored && text === "" && (
        <button type="button" className="text-blue-600 underline" onClick={() => setText(draft.restored!)}>
          前回の下書きを復元する
        </button>
      )}
      <textarea className="h-24 w-full rounded-md border border-slate-300 p-2" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex items-center justify-between">
        <span className="text-slate-500">{draft.savedAt ? `${new Date(draft.savedAt).toLocaleTimeString("ja-JP")} に下書きを保存しました` : "未保存"}</span>
        <button className="rounded-md bg-slate-900 px-3 py-1.5 text-white" type="submit">送信</button>
      </div>
    </form>
  );
}
