import { useState } from "react";
import { useUnsavedChangesWarning } from "./useUnsavedChangesWarning";

export default function Demo() {
  const [text, setText] = useState("");
  const [saved, setSaved] = useState("");
  const dirty = text !== saved;
  const { confirmLeave } = useUnsavedChangesWarning(dirty);
  return (
    <div className="space-y-2 text-sm">
      <textarea className="w-full rounded-md border border-slate-300 p-2" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5" disabled={!dirty} onClick={() => setSaved(text)}>保存</button>
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5" onClick={() => { if (confirmLeave()) setText(""); }}>別の画面へ（未保存なら確認）</button>
      </div>
      <p className="text-slate-600">{dirty ? "未保存の変更があります（タブを閉じると確認が出ます）" : "保存済みです"}</p>
    </div>
  );
}
