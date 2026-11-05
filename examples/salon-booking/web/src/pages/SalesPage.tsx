import { useState } from 'react';
import { useQuery } from '../lib/useQuery';
import { api, tokenStore, yen } from '../api';

const monthRange = (m: string) => { const [y, mo] = m.split('-').map(Number) as [number, number]; return { from: `${m}-01`, to: `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}` }; };

export function SalesPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const { from, to } = monthRange(month);
  const r = useQuery(`sales:${month}`, (signal) => api<{ days: { date: string; count: number; total: number }[]; count: number; total: number; tax: number }>(`/reports/sales?from=${from}&to=${to}`, { signal }));
  // CSV は認証ヘッダーが必要なので fetch → Blob で保存する
  const download = async () => {
    const res = await fetch(`/api/reports/sales.csv?from=${from}&to=${to}`, { headers: { authorization: `Bearer ${tokenStore.get()}` } });
    if (!res.ok) return alert('ダウンロードできませんでした');
    const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = `sales-${month}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">売上（来店済みベース）</h1>
      <div className="flex items-center gap-3"><input aria-label="月" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="rounded border border-slate-300 px-3 py-2" /><button type="button" onClick={() => void download()} className="rounded border border-slate-300 px-3 py-2 text-sm">CSV</button></div>
      {r.error ? <p role="alert" className="text-red-600">{r.error.message}</p> : r.data && <>
        <p>{r.data.count}件　合計 <strong>{yen(r.data.total)}</strong>（うち消費税 {yen(r.data.tax)}）</p>
        <table className="w-full max-w-md text-sm"><thead><tr className="text-left"><th>日付</th><th>件数</th><th className="text-right">金額</th></tr></thead><tbody>{r.data.days.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.count}</td><td className="text-right">{yen(d.total)}</td></tr>)}</tbody></table></>}
    </div>
  );
}
