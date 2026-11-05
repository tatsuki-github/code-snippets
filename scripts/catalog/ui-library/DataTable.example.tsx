import { useState } from "react";
import { DataTable, type Column } from "./DataTable";

type Customer = { id: string; name: string; plan: string; mrr: number | null };
const rows: Customer[] = Array.from({ length: 23 }, (_, i) => ({ id: `c${i + 1}`, name: `顧客 ${i + 1}`, plan: i % 3 ? "Pro" : "Free", mrr: i % 5 === 0 ? null : (i + 1) * 980 }));
const columns: Column<Customer>[] = [
  { key: "name", header: "名前", sortValue: (r) => r.name },
  { key: "plan", header: "プラン", sortValue: (r) => r.plan },
  { key: "mrr", header: "月額", align: "right", sortValue: (r) => r.mrr, render: (r) => (r.mrr === null ? "-" : `¥${r.mrr.toLocaleString()}`) },
];

export default function Example() {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <div className="space-y-2 p-4">
      <DataTable caption="顧客一覧" columns={columns} rows={rows} getRowId={(r) => r.id} pageSize={10} selectable onSelectionChange={setSelected} initialSort={{ key: "name", dir: "asc" }} />
      <p className="text-sm text-slate-600">選択中: {selected.length} 件</p>
    </div>
  );
}
