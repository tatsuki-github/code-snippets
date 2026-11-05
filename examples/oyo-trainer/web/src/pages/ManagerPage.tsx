import { useState } from 'react';
import { DataTable, type Column } from '../lib/DataTable';
import { useQuery } from '../lib/useQuery';
import { api, tokenStore } from '../api';

type Row = { email: string; sessions: number; avgTotal: number; best: number; criteria: { id: string; label: string; avg: number }[] };
export function ManagerPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const q = `from=${month}-01&to=${month}-${String(last).padStart(2, '0')}`;
  const r = useQuery(`progress:${month}`, (signal) => api<{ items: Row[] }>(`/reports/progress?${q}`, { signal }));
  const u = useQuery(`usage:${month}`, (signal) => api<{ byKind: { kind: string; calls: number; costUsd: number }[] }>(`/reports/usage?${q}`, { signal }));
  const csv = async () => { const res = await fetch(`/api/reports/progress.csv?${q}`, { headers: { authorization: `Bearer ${tokenStore.get()}` } }); const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = `progress-${month}.csv`; a.click(); URL.revokeObjectURL(a.href); };
  const columns: Column<Row>[] = [{ key: 'email', header: '研修生' }, { key: 'sessions', header: '回数' }, { key: 'avgTotal', header: '平均点' }, { key: 'best', header: '最高点' }, { key: 'criteria', header: '項目別の平均', render: (x) => x.criteria.map((c) => `${c.label} ${c.avg}`).join(' / ') }];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">受講状況</h1>
      <div className="flex items-center gap-3"><input aria-label="月" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="rounded border px-3 py-2" /><button type="button" onClick={() => void csv()} className="rounded border px-3 py-2 text-sm">CSV</button></div>
      {u.data && <p className="text-sm text-slate-600">AI 利用量: {u.data.byKind.map((k) => `${k.kind} ${k.calls}回 $${k.costUsd.toFixed(3)}`).join('、') || 'なし'}</p>}
      {r.error ? <p role="alert" className="text-red-600">{r.error.message}</p> : <DataTable caption="受講状況" columns={columns} rows={r.data?.items ?? []} getRowId={(x) => x.email} loading={r.isLoading && !r.data} emptyText="この月の受講はありません" pageSize={50} />}
    </div>
  );
}
