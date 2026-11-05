import { useState } from 'react';
import { DataTable, type Column } from '../lib/DataTable';
import { invalidateQueries, useMutation, useQuery } from '../lib/useQuery';
import { api, jst, STATUS, yen, type Booking, type Role } from '../api';

export function BookingsPage({ role }: { role: Role }) {
  const PAGE = 20;
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const key = `bookings:${page}:${status}:${q}`;
  const list = useQuery(key, (signal) => api<{ items: Booking[]; total: number }>(`/bookings?limit=${PAGE}&offset=${page * PAGE}${status ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}&sort=-startsAt`, { signal }));
  const refresh = () => invalidateQueries('bookings', { prefix: true });
  const change = useMutation((a: { b: Booking; status: 'completed' | 'no_show' }) => api(`/bookings/${a.b.id}/status`, { method: 'PATCH', body: { status: a.status, version: a.b.version } }), { onSuccess: refresh });
  const cancel = useMutation((b: Booking) => api(`/bookings/${b.id}/cancel`, { method: 'POST', body: { refund: true } }), { onSuccess: refresh });
  const retry = useMutation((b: Booking) => api(`/bookings/${b.id}/retry-refund`, { method: 'POST' }), { onSuccess: refresh });
  const canManage = role !== 'staff';
  const columns: Column<Booking>[] = [
    { key: 'startsAt', header: '日時', render: (r) => jst(r.startsAt) },
    { key: 'customerName', header: 'お客様', render: (r) => `${r.customerName}（${r.customerPhone}）` },
    { key: 'menuName', header: 'メニュー', render: (r) => `${r.menuName} ${yen(r.priceYen)}` },
    { key: 'status', header: '状態', render: (r) => <>{STATUS[r.status] ?? r.status}{r.refundStatus === 'failed' && <strong className="ml-1 text-red-700">返金失敗</strong>}</> },
    { key: 'actions', header: '', render: (r) => (
      <span className="space-x-2 text-sm">
        {r.status === 'confirmed' && new Date(r.startsAt) <= new Date() && <><button type="button" className="underline" onClick={() => void change.mutate({ b: r, status: 'completed' })}>来店済み</button><button type="button" className="underline" onClick={() => void change.mutate({ b: r, status: 'no_show' })}>欠席</button></>}
        {canManage && (r.status === 'confirmed' || r.status === 'pending_payment') && <button type="button" className="text-red-700 underline" onClick={() => { if (confirm(`${r.customerName} 様の予約をキャンセル（返金）しますか？`)) void cancel.mutate(r); }}>キャンセル</button>}
        {canManage && r.refundStatus === 'failed' && <button type="button" className="text-red-700 underline" onClick={() => void retry.mutate(r)}>返金を再実行</button>}
      </span>) },
  ];
  const err = change.error ?? cancel.error ?? retry.error;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">予約一覧</h1>
      <div className="flex flex-wrap gap-3">
        <input aria-label="検索" placeholder="名前・電話・予約番号" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="rounded border border-slate-300 px-3 py-2 text-sm" />
        <select aria-label="状態" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} className="rounded border border-slate-300 px-3 py-2 text-sm"><option value="">すべて</option>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      {err && <p role="alert" className="text-sm text-red-600">{err.message}</p>}
      {list.error ? <p role="alert" className="text-red-600">{list.error.message}</p> : <DataTable caption="予約一覧" columns={columns} rows={list.data?.items ?? []} getRowId={(r) => String(r.id)} loading={list.isLoading && !list.data} emptyText="予約はありません" pageSize={PAGE} total={list.data?.total} page={page} onPageChange={setPage} />}
    </div>
  );
}
