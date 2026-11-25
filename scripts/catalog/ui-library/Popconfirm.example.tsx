import { useState } from "react";
import { Popconfirm } from "./Popconfirm";

export default function Demo() {
  const [rows, setRows] = useState(["見積 #1024", "見積 #1025", "見積 #1026"]);
  return (
    <ul className="max-w-sm divide-y divide-slate-200 rounded-md border border-slate-200 pt-20">
      {rows.map((r) => (
        <li key={r} className="flex items-center justify-between px-3 py-2 text-sm">
          {r}
          <Popconfirm
            title={`${r} を削除しますか？`}
            description="削除すると元に戻せません。"
            confirmText="削除"
            onConfirm={() => new Promise<void>((resolve) => setTimeout(() => (setRows((x) => x.filter((v) => v !== r)), resolve()), 500))}
          >
            {({ ref, ...p }) => (
              <button ref={ref} type="button" {...p} className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50">
                削除
              </button>
            )}
          </Popconfirm>
        </li>
      ))}
    </ul>
  );
}
