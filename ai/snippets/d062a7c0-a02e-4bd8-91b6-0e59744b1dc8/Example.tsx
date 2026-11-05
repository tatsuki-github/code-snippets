import { invalidateQueries, useMutation, useQuery } from "./useQuery";

type Todo = { id: number; title: string };
const api = {
  list: async (signal: AbortSignal): Promise<Todo[]> => { const r = await fetch("/api/todos", { signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); },
  add: async (title: string): Promise<Todo> => { const r = await fetch("/api/todos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title }) }); if (!r.ok) throw new Error("追加に失敗しました"); return r.json(); },
};

export default function Example() {
  const todos = useQuery("todos", api.list, { staleMs: 10_000 });
  const add = useMutation(api.add, { onSuccess: () => invalidateQueries("todos") }); // 追加後に一覧を再取得
  if (todos.isLoading) return <p>読み込み中…</p>;
  if (todos.error) return <p role="alert">{todos.error.message} <button onClick={() => void todos.refetch()}>再試行</button></p>;
  return (
    <div className="p-4">
      <ul>{todos.data?.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
      <button disabled={add.isPending} onClick={() => void add.mutate("新しいタスク")}>追加</button>
      {add.error && <p role="alert">{add.error.message}</p>}
    </div>
  );
}
