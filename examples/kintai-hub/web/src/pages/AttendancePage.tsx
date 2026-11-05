import { useState } from 'react';
import { DataTable, type Column } from '../lib/DataTable';
import { useQuery } from '../lib/useQuery';
import { api, hhmm, tokenStore, type Client, type MonthRow } from '../api';

export function AttendancePage() {
  const clients = useQuery('clients', (signal) => api<{ items: Client[] }>('/clients?limit=100&sort=code', { signal }));
  const [clientId, setClientId] = useState('');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const r = useQuery(`att:${clientId}:${month}`, (signal) => api<{ items: MonthRow[]; from: string; to: string; issueCount: number }>(`/clients/${clientId}/attendance?month=${month}`, { signal }), { enabled: !!clientId });
  const download = async (q: string, name: string) => {
    const res = await fetch(`/api/clients/${clientId}/attendance.csv?month=${month}&${q}`, { headers: { authorization: `Bearer ${tokenStore.get()}` } });
    if (!res.ok) return alert('ダウンロードできませんでした');
    const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = name; a.click(); URL.revokeObjectURL(a.href);
  };
  const columns: Column<MonthRow>[] = [
    { key: 'code', header: '社員番号' }, { key: 'name', header: '氏名' },
    { key: 'workDays', header: '出勤日数' },
    { key: 'workMinutes', header: '総労働', render: (x) => hhmm(x.workMinutes) },
    { key: 'overtimeMinutes', header: '法定外残業', render: (x) => hhmm(x.overtimeMinutes) },
    { key: 'nightMinutes', header: '深夜', render: (x) => hhmm(x.nightMinutes) },
    { key: 'legalHolidayMinutes', header: '法定休日', render: (x) => hhmm(x.legalHolidayMinutes) },
    { key: 'issueDays', header: '要確認', render: (x) => (x.issueDays ? <strong className="text-red-700">{x.issueDays}日</strong> : '-') },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">月次勤怠</h1>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="顧問先" value={clientId} onChange={(e) => setClientId(e.target.value)} className="rounded border px-3 py-2"><option value="">顧問先を選択</option>{clients.data?.items.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}</select>
        <input aria-label="月" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="rounded border px-3 py-2" />
        <button type="button" disabled={!clientId} onClick={() => void download('encoding=sjis&unit=decimal', `attendance-${month}-sjis.csv`)} className="rounded border px-3 py-2 text-sm disabled:opacity-40">CSV（Shift_JIS・小数時間）</button>
        <button type="button" disabled={!clientId} onClick={() => void download('', `attendance-${month}.csv`)} className="rounded border px-3 py-2 text-sm disabled:opacity-40">CSV（Excel）</button>
      </div>
      {r.data && <p className="text-sm">{r.data.from} 〜 {r.data.to}　{r.data.issueCount > 0 ? <strong className="text-red-700">打刻の確認が必要な日が {r.data.issueCount} 日あります（退勤漏れなど）。修正してから出力してください。</strong> : '打刻の問題はありません'}</p>}
      {r.error ? <p role="alert" className="text-red-600">{r.error.message}</p> : clientId && <DataTable caption="月次勤怠" columns={columns} rows={r.data?.items ?? []} getRowId={(x) => String(x.employeeId)} loading={r.isLoading && !r.data} emptyText="社員がいません" pageSize={50} />}
    </div>
  );
}
