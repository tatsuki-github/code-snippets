import { useState } from "react";
import { useAsync } from "./useAsync";

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

export default function Demo() {
  const [id, setId] = useState(1);
  const { data, error, loading, reload } = useAsync(async (signal) => {
    await wait(600, signal);
    if (id === 3) throw new Error("ID 3 は取得できません");
    return { id, name: `ユーザー ${id}` };
  }, [id]);

  return (
    <div className="space-y-3 text-sm text-slate-700">
      <div className="flex gap-2">
        {[1, 2, 3].map((n) => (
          <button key={n} className="rounded-md border border-slate-300 bg-white px-3 py-1 hover:bg-slate-50" onClick={() => setId(n)}>
            ID {n}
          </button>
        ))}
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1 hover:bg-slate-50" onClick={reload}>再読込</button>
      </div>
      {loading ? <p>読み込み中…</p> : error ? <p className="text-red-600">{error.message}</p> : <p>{data?.name}</p>}
    </div>
  );
}
