import { useState } from "react";
import { useInfiniteScroll } from "./useInfiniteScroll";

export default function Demo() {
  const [items, setItems] = useState(() => Array.from({ length: 15 }, (_, i) => i + 1));
  const [loading, setLoading] = useState(false);
  const hasMore = items.length < 60;

  const { sentinelRef } = useInfiniteScroll({
    hasMore,
    loading,
    onLoadMore: async () => {
      setLoading(true);
      await new Promise((r) => setTimeout(r, 500));
      setItems((cur) => [...cur, ...Array.from({ length: 15 }, (_, i) => cur.length + i + 1)]);
      setLoading(false);
    },
  });

  return (
    <div className="h-64 max-w-sm overflow-y-auto rounded-lg border border-slate-200">
      <ul className="divide-y divide-slate-100 text-sm text-slate-700">
        {items.map((n) => (
          <li key={n} className="px-3 py-2">アイテム {n}</li>
        ))}
      </ul>
      <div ref={sentinelRef} className="p-3 text-center text-xs text-slate-400">
        {loading ? "読み込み中…" : hasMore ? "" : "すべて表示しました"}
      </div>
    </div>
  );
}
