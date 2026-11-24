import { useUndoRedo } from "./useUndoRedo";

type Row = { id: number; name: string };

export default function Demo() {
  const { value: rows, set, undo, redo, canUndo, canRedo } = useUndoRedo<Row[]>([{ id: 1, name: "見積" }], { hotkeys: true, limit: 50 });
  return (
    <div className="max-w-sm space-y-2 text-sm">
      <div className="flex gap-2">
        <button type="button" onClick={undo} disabled={!canUndo} className="rounded border px-2 py-1 disabled:opacity-40">
          元に戻す
        </button>
        <button type="button" onClick={redo} disabled={!canRedo} className="rounded border px-2 py-1 disabled:opacity-40">
          やり直す
        </button>
        <button type="button" onClick={() => set((r) => [...r, { id: Date.now(), name: "" }])} className="rounded border px-2 py-1">
          行を追加
        </button>
      </div>
      {rows.map((r) => (
        <input
          key={r.id}
          value={r.name}
          aria-label="項目名"
          // 同じ行への連続入力は 1 回の「元に戻す」でまとめて戻る
          onChange={(e) => set((prev) => prev.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)), `name-${r.id}`)}
          className="block w-full rounded border px-2 py-1"
        />
      ))}
    </div>
  );
}
