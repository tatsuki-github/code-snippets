import { useMemo } from "react";
import { VirtualList } from "./VirtualList";

export default function Demo() {
  const rows = useMemo(() => Array.from({ length: 50000 }, (_, i) => `行 ${i + 1}`), []);

  return (
    <div className="max-w-sm space-y-2">
      <p className="text-sm text-slate-500">50,000 件でも表示中の行だけ描画します</p>
      <VirtualList
        className="rounded-lg border border-slate-200"
        items={rows}
        height={240}
        itemHeight={36}
        renderItem={(row, i) => (
          <div className={["flex h-full items-center px-3 text-sm", i % 2 ? "bg-slate-50" : "bg-white"].join(" ")}>{row}</div>
        )}
      />
    </div>
  );
}
