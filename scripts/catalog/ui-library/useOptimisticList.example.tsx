import { useOptimisticList } from "./useOptimisticList";

type Todo = { id: string; title: string; done: boolean };
const api = { toggle: (_id: string) => new Promise<void>((resolve, reject) => setTimeout(() => (Math.random() < 0.3 ? reject(new Error("保存できませんでした")) : resolve()), 600)) };

export default function Demo() {
  const todos = useOptimisticList<Todo>([
    { id: "1", title: "見積書を送る", done: false },
    { id: "2", title: "請求書を確認する", done: true },
  ]);
  return (
    <div className="space-y-2 text-sm">
      <ul className="space-y-1">
        {todos.items.map((t) => (
          <li key={t.id}>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={t.done}
                onChange={() => todos.run((list) => list.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)), () => api.toggle(t.id))}
              />
              <span className={t.done ? "text-slate-400 line-through" : ""}>{t.title}</span>
            </label>
          </li>
        ))}
      </ul>
      {todos.pending > 0 && <p className="text-slate-500">保存中…</p>}
      {todos.error && <p className="text-rose-600">{todos.error.message}（元に戻しました）</p>}
    </div>
  );
}
