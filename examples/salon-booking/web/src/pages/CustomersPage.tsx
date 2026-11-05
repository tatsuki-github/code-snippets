import { useState } from 'react';
import { DataTable, type Column } from '../lib/DataTable';
import { invalidateQueries, useQuery } from '../lib/useQuery';
import { useForm } from '../lib/useForm';
import { api, type Customer } from '../api';

type Values = { name: string; kana: string; phone: string };

export function CustomersPage() {
  const PAGE = 20;
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const list = useQuery(`customers:${page}:${q}`, (signal) => api<{ items: Customer[]; total: number }>(`/customers?limit=${PAGE}&offset=${page * PAGE}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal }));
  const form = useForm<Values>({
    initialValues: { name: '', kana: '', phone: '' },
    validate: (v) => ({ ...(v.name.trim() ? {} : { name: '氏名を入力してください' }), ...(v.phone.replace(/\D/g, '').length >= 10 ? {} : { phone: '電話番号を入力してください' }) }),
    onSubmit: async (v) => { await api('/customers', { method: 'POST', body: v }); invalidateQueries('customers', { prefix: true }); form.reset(); },
  });
  const columns: Column<Customer>[] = [{ key: 'name', header: '氏名' }, { key: 'kana', header: 'フリガナ' }, { key: 'phone', header: '電話' }, { key: 'email', header: 'メール', render: (r) => r.email ?? '-' }];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">顧客</h1>
      <form onSubmit={form.handleSubmit} noValidate className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4">
        {(['name', 'kana', 'phone'] as const).map((k) => <label key={k} className="block text-sm">{{ name: '氏名', kana: 'フリガナ', phone: '電話番号' }[k]}<input {...form.getFieldProps(k)} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" />{form.errors[k] && <span role="alert" className="text-xs text-red-600">{form.errors[k]}</span>}</label>)}
        <div className="flex items-end"><button type="submit" disabled={form.isSubmitting} className="w-full rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">追加</button></div>
        {form.submitError && <p role="alert" className="text-sm text-red-600 sm:col-span-4">{form.submitError}</p>}
      </form>
      <input aria-label="顧客検索" placeholder="名前・かな・電話で検索" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="rounded border border-slate-300 px-3 py-2 text-sm" />
      {list.error ? <p role="alert" className="text-red-600">{list.error.message}</p> : <DataTable caption="顧客一覧" columns={columns} rows={list.data?.items ?? []} getRowId={(r) => r.id} loading={list.isLoading && !list.data} emptyText="顧客がいません" pageSize={PAGE} total={list.data?.total} page={page} onPageChange={setPage} />}
    </div>
  );
}
