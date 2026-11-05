import { useState } from 'react';
import { DataTable, type Column } from '../lib/DataTable';
import { invalidateQueries, useMutation, useQuery } from '../lib/useQuery';
import { api, type DocRow } from '../api';

/** 書類の承認待ち一覧。宛先（顧問先・社員）と書類を目で確認してから、アップロード者とは別のスタッフが公開する。 */
export function DocumentsPage({ meId }: { meId: number }) {
  const [status, setStatus] = useState('pending_review');
  const list = useQuery(`docs:${status}`, (signal) => api<{ items: DocRow[] }>(`/documents?status=${status}`, { signal }));
  const refresh = () => invalidateQueries('docs', { prefix: true });
  const act = useMutation((a: { id: number; op: 'approve' | 'reject' }) => api(`/documents/${a.id}/${a.op}`, { method: 'POST', body: {} }), { onSuccess: refresh });
  const columns: Column<DocRow>[] = [
    { key: 'recipient', header: '宛先', render: (r) => <strong>{r.clientCode} / {r.employeeCode} {r.employeeName}</strong> },
    { key: 'title', header: '書類', render: (r) => r.title },
    { key: 'fileName', header: 'ファイル名' },
    { key: 'actions', header: '', render: (r) => r.status !== 'pending_review' ? null : (
      <span className="space-x-3 text-sm"><a className="underline" href={`/api/documents/${r.id}/file`} onClick={async (e) => { e.preventDefault(); const t = sessionStorage.getItem('token'); const res = await fetch(`/api/documents/${r.id}/file`, { headers: { authorization: `Bearer ${t}` } }); window.open(URL.createObjectURL(await res.blob())); }}>内容を確認</a>
        {r.uploadedBy === meId ? <span className="text-slate-500">（別のスタッフが承認します）</span> : <><button type="button" className="underline" onClick={() => void act.mutate({ id: r.id, op: 'approve' })}>宛先と内容を確認した。公開する</button><button type="button" className="text-red-700 underline" onClick={() => void act.mutate({ id: r.id, op: 'reject' })}>却下</button></>}</span>) },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">書類の配布</h1>
      <select aria-label="状態" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border px-3 py-2 text-sm"><option value="pending_review">承認待ち</option><option value="published">公開済み</option><option value="rejected">却下</option></select>
      {act.error && <p role="alert" className="text-sm text-red-600">{act.error.message}</p>}
      {list.error ? <p role="alert" className="text-red-600">{list.error.message}</p> : <DataTable caption="書類" columns={columns} rows={list.data?.items ?? []} getRowId={(r) => String(r.id)} loading={list.isLoading && !list.data} emptyText="該当する書類はありません" pageSize={50} />}
    </div>
  );
}
