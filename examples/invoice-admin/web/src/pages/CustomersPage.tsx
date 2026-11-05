import { useState } from 'react';
import { DataTable, type Column } from '../lib/DataTable';
import { invalidateQueries, useMutation, useQuery } from '../lib/useQuery';
import { useForm } from '../lib/useForm';
import { api, type Customer } from '../api';

type Values = { name: string; email: string; invoiceRegNumber: string };

export function CustomersPage({ isAdmin }: { isAdmin: boolean }) {
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(0);
  const list = useQuery(`customers:page:${page}`, (signal) => api<{ items: Customer[]; total: number }>(`/customers?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}&sort=name`, { signal }));
  const refreshCustomers = () => invalidateQueries('customers', { prefix: true });
  const remove = useMutation((id: string) => api(`/customers/${id}`, { method: 'DELETE' }), { onSuccess: refreshCustomers });
  const form = useForm<Values>({
    initialValues: { name: '', email: '', invoiceRegNumber: '' },
    validate: (v) => ({
      ...(v.name.trim() ? {} : { name: '会社名を入力してください' }),
      ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? {} : { email: 'メールアドレスの形式が正しくありません' }),
      ...(v.invoiceRegNumber === '' || /^T\d{13}$/.test(v.invoiceRegNumber) ? {} : { invoiceRegNumber: 'T + 13桁の数字で入力してください' }),
    }),
    onSubmit: async (v) => {
      await api('/customers', { method: 'POST', body: { name: v.name, email: v.email, ...(v.invoiceRegNumber ? { invoiceRegNumber: v.invoiceRegNumber } : {}) } });
      refreshCustomers();
      form.reset();
    },
  });
  const columns: Column<Customer>[] = [
    { key: 'name', header: '会社名', sortValue: (r) => r.name },
    { key: 'email', header: 'メール', sortValue: (r) => r.email },
    { key: 'invoiceRegNumber', header: '登録番号', render: (r) => r.invoiceRegNumber ?? '-' },
    { key: 'actions', header: '', render: (r) => isAdmin ? <button type="button" className="text-sm text-red-700 underline disabled:opacity-40" disabled={remove.isPending} onClick={() => { if (confirm(`${r.name} を削除しますか？`)) void remove.mutate(r.id); }}>削除</button> : null },
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">顧客</h1>
      <form onSubmit={form.handleSubmit} noValidate className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4">
        {(['name', 'email', 'invoiceRegNumber'] as const).map((k) => (
          <label key={k} className="block text-sm">{k === 'name' ? '会社名' : k === 'email' ? 'メール' : '登録番号（任意）'}
            <input {...form.getFieldProps(k)} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" />
            {form.errors[k] && <span role="alert" className="text-xs text-red-600">{form.errors[k]}</span>}
          </label>
        ))}
        <div className="flex items-end"><button type="submit" disabled={form.isSubmitting} className="w-full rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">追加</button></div>
        {form.submitError && <p role="alert" className="text-sm text-red-600 sm:col-span-4">{form.submitError}</p>}
      </form>
      {remove.error && <p role="alert" className="text-sm text-red-600">{remove.error.message}</p>}
      {list.error ? <p role="alert" className="text-red-600">{list.error.message}</p> : <DataTable caption="顧客一覧" columns={columns} rows={list.data?.items ?? []} getRowId={(r) => r.id} loading={list.isLoading && !list.data} emptyText="顧客がまだ登録されていません" pageSize={PAGE_SIZE} total={list.data?.total} page={page} onPageChange={setPage} />}
    </div>
  );
}
