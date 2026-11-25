import { useState } from "react";
import { PullToRefresh } from "./PullToRefresh";

export default function Demo() {
  const [items, setItems] = useState(["お知らせ 3", "お知らせ 2", "お知らせ 1"]);
  const refresh = () =>
    new Promise<void>((resolve) =>
      setTimeout(() => {
        setItems((x) => [`お知らせ ${x.length + 1}`, ...x]);
        resolve();
      }, 800)
    );
  return (
    <div className="max-w-sm rounded-lg border border-slate-200">
      <PullToRefresh onRefresh={refresh}>
        <ul className="divide-y divide-slate-100 bg-white">
          {items.map((i) => (
            <li key={i} className="px-4 py-3 text-sm">
              {i}
            </li>
          ))}
        </ul>
      </PullToRefresh>
    </div>
  );
}
