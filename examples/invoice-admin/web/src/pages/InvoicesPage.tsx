import { useState } from 'react';
import { DataTable, type Column } from '../lib/DataTable';
import { invalidateQueries, useMutation, useQuery } from '../lib/useQuery';
import { api, tokenStore, yen, type Customer, type Invoice } from '../api';

type Line = { description: string; quantity: number; unitMinor: number; taxRate: '10' | '8' | '0' };
const blank = (): Line => ({ description: '', quantity: 1, unitMinor: 0, taxRate: '10' });

export function InvoicesPage() {
  const invoices = useQuery('invoices', (signal) => api<{ items: Invoice[]; total: number }>('/invoices?limit=100', { signal }));
  const customers = useQuery('customers:select', (signal) => api<{ items: Customer[]; total: number }>('/customers?limit=100&sort=name', { signal }));
  const [customerId, setCustomerId] = useState('');
  const [lines, setLines] = useState<Line[]>([blank()]);
  const create = useMutation((body: unknown) => api('/invoices', { method: 'POST', body }), { onSuccess: () => { invalidateQueries('invoices'); setLines([blank()]); } });
  const [csvError, setCsvError] = useState<string | null>(null);

  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const valid = customerId !== '' && lines.every((l) => l.description.trim() && l.quantity >= 1);

  // CSV は認証が必要なため、Authorization ヘッダー付きで取得して保存する（<a href> では送れない）
  const downloadCsv = async () => {
    setCsvError(null);
    const res = await fetch('/api/invoices/export.csv', { headers: { authorization: `Bearer ${tokenStore.get() ?? ''}` } });
    if (!res.ok) return setCsvError('CSV の取得に失敗しました');
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: 'invoices.csv' });
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: Column<Invoice>[] = [
    { key: 'number', header: '請求番号', sortValue: (r) => r.number },
    { key: 'customerName', header: '顧客', sortValue: (r) => r.customerName },
    { key: 'issuedAt', header: '発行日', sortValue: (r) => r.issuedAt },
    { key: 'dueDate', header: '支払期日', sortValue: (r) => r.dueDate },
    { key: 'tax', header: '消費税', align: 'right', render: (r) => yen(r.tax) },
    { key: 'total', header: '合計', align: 'right', sortValue: (r) => r.total, render: (r) => yen(r.total) },
  ];
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><h1 className="text-xl font-bold">請求書</h1><button type="button" onClick={() => void downloadCsv()} className="rounded border border-slate-300 px-3 py-1 text-sm">CSV ダウンロード</button></div>
      {csvError && <p role="alert" className="text-sm text-red-600">{csvError}</p>}
      <form className="space-y-3 rounded-lg border border-slate-200 bg-white p-4" onSubmit={(e) => { e.preventDefault(); if (valid) void create.mutate({ customerId: Number(customerId), lines: lines.map((l) => ({ ...l, quantity: Number(l.quantity), unitMinor: Number(l.unitMinor) })) }); }}>
        <label className="block text-sm">顧客
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-3 py-2 sm:w-72"><option value="">選択してください</option>{customers.data?.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </label>
        {lines.map((l, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_5rem_8rem_6rem_auto]">
            <input aria-label={`明細${i + 1} 内容`} placeholder="内容" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
            <input aria-label={`明細${i + 1} 数量`} type="number" min={1} value={l.quantity} onChange={(e) => setLine(i, { quantity: Number(e.target.value) })} className="rounded border border-slate-300 px-3 py-2" />
            <input aria-label={`明細${i + 1} 単価`} type="number" value={l.unitMinor} onChange={(e) => setLine(i, { unitMinor: Number(e.target.value) })} className="rounded border border-slate-300 px-3 py-2" />
            <select aria-label={`明細${i + 1} 税率`} value={l.taxRate} onChange={(e) => setLine(i, { taxRate: e.target.value as Line['taxRate'] })} className="rounded border border-slate-300 px-2 py-2"><option value="10">10%</option><option value="8">8%</option><option value="0">非課税</option></select>
            <button type="button" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))} className="text-sm text-slate-600 underline disabled:opacity-30">削除</button>
          </div>
        ))}
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setLines([...lines, blank()])} className="text-sm text-blue-700 underline">明細を追加</button>
          <button type="submit" disabled={!valid || create.isPending} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">請求書を発行</button>
        </div>
        {create.error && <p role="alert" className="text-sm text-red-600">{create.error.message}</p>}
      </form>
      {invoices.error ? <p role="alert" className="text-red-600">{invoices.error.message}</p> : <DataTable caption="請求書一覧" columns={columns} rows={invoices.data?.items ?? []} getRowId={(r) => String(r.id)} loading={invoices.isLoading} emptyText="請求書がまだありません" pageSize={10} />}
    </div>
  );
}
