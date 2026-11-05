import { useState } from 'react';
import { invalidateQueries, useQuery } from '../lib/useQuery';
import { api, tokenStore, yen, type Billing } from '../api';

/** 月次請求: 計算 → エラー・警告の確認 → 別の職員が確定 → Shift_JIS の請求データを出力。 */
export function BillingPage({ meId }: { meId: number }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const q = useQuery(`billing:${month}`, (signal) => api<Billing>(`/billing/${month}`, { signal }), { staleMs: 0 });
  const [msg, setMsg] = useState('');
  const act = async (path: string, ok: string) => { setMsg(''); try { await api(`/billing/${month}/${path}`, { method: 'POST', body: path === 'reopen' ? { reason: prompt('取り消す理由') ?? '' } : {} }); setMsg(ok); invalidateQueries('billing', { prefix: true }); } catch (e) { setMsg((e as Error).message); } };
  const download = async () => { const res = await fetch(`/api/billing/${month}/export.csv`, { headers: { authorization: `Bearer ${tokenStore.get()}` } }); if (!res.ok) return setMsg('出力できませんでした'); const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = `billing-${month}.csv`; a.click(); URL.revokeObjectURL(a.href); };
  const b = q.data;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">月次請求</h1>
      <div className="flex flex-wrap items-center gap-3">
        <input aria-label="請求月" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="rounded border px-3 py-2" />
        <button type="button" disabled={b?.status === 'confirmed'} onClick={() => void act('run', '計算しました')} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{b ? '再計算' : '請求を計算'}</button>
        {b?.status === 'draft' && <button type="button" disabled={b.errors > 0 || b.createdBy === meId} title={b.createdBy === meId ? '計算した本人は確定できません' : ''} onClick={() => void act('confirm', '確定しました')} className="rounded border px-4 py-2 disabled:opacity-40">確定する（別の職員）</button>}
        {b?.status === 'confirmed' && <button type="button" onClick={() => void download()} className="rounded border px-4 py-2">請求データを出力（Shift_JIS）</button>}
      </div>
      {msg && <p role="status" className="text-sm">{msg}</p>}
      {q.error && <p className="text-sm text-slate-600">{q.error.message}</p>}
      {b && <>
        <p>状態: <strong>{b.status === 'confirmed' ? '確定済み' : '下書き'}</strong>　請求額 {yen(b.claimYen)}（費用額 {yen(b.totalYen)}）　<span className={b.errors ? 'font-bold text-red-700' : ''}>エラー {b.errors} 件</span>・警告 {b.warnings} 件</p>
        {b.issues.length > 0 && <ul aria-label="確認事項" className="space-y-1 text-sm">{b.issues.map((x, i) => <li key={i} className={x.level === 'error' ? 'text-red-700' : 'text-amber-700'}>{x.level === 'error' ? '【エラー】' : '【警告】'}{x.name && `${x.name}: `}{x.message}</li>)}</ul>}
        <table className="w-full max-w-3xl text-sm"><thead><tr className="text-left"><th>利用者</th><th className="text-right">単位数</th><th className="text-right">費用額</th><th className="text-right">利用者負担</th><th className="text-right">請求額</th></tr></thead>
          <tbody>{b.recipients.map((r) => <tr key={r.recipientId}><td>{r.name}</td><td className="text-right">{r.units}</td><td className="text-right">{yen(r.amountYen)}</td><td className="text-right">{yen(r.copayYen)}</td><td className="text-right">{yen(r.claimYen)}</td></tr>)}</tbody></table>
      </>}
    </div>
  );
}
