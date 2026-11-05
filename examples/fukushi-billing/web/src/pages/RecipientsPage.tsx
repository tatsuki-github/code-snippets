import { useState } from 'react';
import { DataTable, type Column } from '../lib/DataTable';
import { invalidateQueries, useQuery } from '../lib/useQuery';
import { api, ApiError, upload, type Recipient } from '../api';

type Preview = { dryRun: boolean; create: number; update: number; warnings: { row: number; message: string }[] };
const INITIALS = ['ア', 'カ', 'サ', 'タ', 'ナ', 'ハ', 'マ', 'ヤ', 'ラ', 'ワ'];

/** 利用者の一覧（受給者証番号はマスク表示）と、Excel / CSV の取り込み（まず検証だけ → 内容を確認してから登録）。 */
export function RecipientsPage() {
  const [initial, setInitial] = useState('');
  const [certNo, setCertNo] = useState('');
  const list = useQuery(`recipients:${initial}:${certNo}`, (signal) => api<{ items: Recipient[]; total: number }>(`/recipients?limit=100${initial ? `&initial=${encodeURIComponent(initial)}` : ''}${certNo.length === 10 ? `&certNo=${certNo}` : ''}`, { signal }));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [errors, setErrors] = useState<{ row: number; message: string }[]>([]);
  const [msg, setMsg] = useState('');
  const check = async (f: File) => {
    setFile(f); setPreview(null); setErrors([]); setMsg('');
    try { setPreview(await upload<Preview>('/recipients/import?dryRun=1', f)); }
    catch (e) { if (e instanceof ApiError && Array.isArray(e.details)) setErrors(e.details as { row: number; message: string }[]); setMsg((e as Error).message); }
  };
  const commit = async () => { if (!file) return; try { const r = await upload<Preview>('/recipients/import', file); setMsg(`登録しました（新規 ${r.create} 件・更新 ${r.update} 件）`); setPreview(null); setFile(null); invalidateQueries('recipients', { prefix: true }); } catch (e) { setMsg((e as Error).message); } };
  const columns: Column<Recipient>[] = [{ key: 'name', header: '氏名' }, { key: 'kana', header: 'フリガナ' }, { key: 'certNo', header: '受給者証番号' }, { key: 'decision', header: '支給決定期間', render: (r) => `${r.decisionFrom}〜${r.decisionTo}` }, { key: 'status', header: '状態', render: (r) => (r.status === 'active' ? '利用中' : '終了') }];
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">利用者</h1>
      <section className="space-y-2 rounded border bg-white p-4" aria-label="一括取り込み">
        <h2 className="font-bold">Excel / CSV から取り込む</h2>
        <p className="text-sm text-slate-600">見出し: 受給者証番号・氏名・フリガナ・生年月日・市町村番号・支給決定開始日・支給決定終了日・負担上限月額（和暦・全角でも読めます）。エラーが1行でもあれば1行も登録しません。</p>
        <input aria-label="取り込むファイル" type="file" accept=".xlsx,.csv" onChange={(e) => e.target.files?.[0] && void check(e.target.files[0])} />
        {msg && <p role="status" className="text-sm">{msg}</p>}
        {errors.length > 0 && <ul className="list-disc pl-5 text-sm text-red-700">{errors.map((x) => <li key={`${x.row}-${x.message}`}>{x.row}行目: {x.message}</li>)}</ul>}
        {preview && <div className="space-y-1 text-sm"><p>検証OK: 新規 {preview.create} 件・更新 {preview.update} 件</p>{preview.warnings.length > 0 && <ul className="list-disc pl-5 text-amber-700">{preview.warnings.map((w) => <li key={w.row}>{w.row}行目: {w.message}</li>)}</ul>}<button type="button" onClick={() => void commit()} className="rounded bg-blue-600 px-4 py-2 text-white">この内容で登録する</button></div>}
      </section>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="絞り込み">
        <button type="button" aria-pressed={initial === ''} className="rounded border px-2 py-1 text-sm" onClick={() => setInitial('')}>すべて</button>
        {INITIALS.map((i) => <button key={i} type="button" aria-pressed={initial === i} className="rounded border px-2 py-1 text-sm aria-pressed:bg-blue-600 aria-pressed:text-white" onClick={() => setInitial(i)}>{i}</button>)}
        <input aria-label="受給者証番号で検索（10桁）" inputMode="numeric" maxLength={10} placeholder="受給者証番号(10桁)" value={certNo} onChange={(e) => setCertNo(e.target.value.replace(/\D/g, ''))} className="ml-2 rounded border px-3 py-1 text-sm" />
      </div>
      {list.error ? <p role="alert" className="text-red-600">{list.error.message}</p> : <DataTable caption="利用者一覧" columns={columns} rows={list.data?.items ?? []} getRowId={(r) => String(r.id)} loading={list.isLoading && !list.data} emptyText="該当する利用者がいません" pageSize={50} />}
    </div>
  );
}
