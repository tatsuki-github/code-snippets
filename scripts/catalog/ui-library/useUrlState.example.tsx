import { useUrlState } from "./useUrlState";

const orders = Array.from({ length: 42 }, (_, i) => ({ id: i + 1, status: ["未払い", "支払済", "キャンセル"][i % 3]! }));

export default function Demo() {
  // ?q=&status=未払い&page=2 のように URL に残る
  const [filter, setFilter, reset] = useUrlState({ q: "", status: [] as string[], page: 1 });
  const hit = orders.filter((o) => (filter.status.length === 0 || filter.status.includes(o.status)) && String(o.id).includes(filter.q));
  const pages = Math.max(1, Math.ceil(hit.length / 10));
  return (
    <div className="max-w-md space-y-2 text-sm">
      <input value={filter.q} onChange={(e) => setFilter({ q: e.target.value, page: 1 })} placeholder="注文番号" aria-label="注文番号で絞り込む" className="w-full rounded border px-2 py-1" />
      <div className="flex gap-2">
        {["未払い", "支払済", "キャンセル"].map((s) => (
          <label key={s} className="flex items-center gap-1">
            <input type="checkbox" checked={filter.status.includes(s)} onChange={(e) => setFilter((p) => ({ status: e.target.checked ? [...p.status, s] : p.status.filter((x) => x !== s), page: 1 }))} />
            {s}
          </label>
        ))}
        <button type="button" onClick={reset} className="ml-auto text-blue-600">
          条件をクリア
        </button>
      </div>
      <p>
        {hit.length} 件中 {(filter.page - 1) * 10 + 1}〜{Math.min(filter.page * 10, hit.length)} 件
      </p>
      <div className="flex gap-1">
        {Array.from({ length: pages }, (_, i) => (
          <button key={i} type="button" aria-current={filter.page === i + 1 ? "page" : undefined} onClick={() => setFilter({ page: i + 1 })} className={`rounded border px-2 ${filter.page === i + 1 ? "bg-slate-900 text-white" : ""}`}>
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}
