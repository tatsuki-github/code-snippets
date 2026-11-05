import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, hm, tokenStore } from '../api';

type Status = { employee: { code: string; name: string; clientName: string }; punches: { id: number; kind: string; at: string }[]; allowed: string[] };
const LABEL: Record<string, string> = { in: '出勤', out: '退勤', break_start: '休憩開始', break_end: '休憩終了' };

/** 社員の打刻画面（/punch）。スマホ前提・大きなボタン。ネットワークが不安定でも、同じ操作は Idempotency-Key で 1 回だけ記録される。 */
export function PunchPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [authed, setAuthed] = useState(!!tokenStore.get());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setStatus(await api<Status>('/punch/status')); setError(''); }
    catch (e) { if (e instanceof ApiError && e.status === 401) { tokenStore.set(null); setAuthed(false); } else setError('通信できません。電波の良い場所でもう一度お試しください'); }
  }, []);
  useEffect(() => { if (authed) void load(); }, [authed, load]);

  const [f, setF] = useState({ clientCode: '', employeeCode: '', pin: '' });
  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { const r = await api<{ accessToken: string }>('/punch/login', { method: 'POST', body: f }); tokenStore.set(r.accessToken); setAuthed(true); setF({ ...f, pin: '' }); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  // 押した直後に通信が切れても、画面を開き直して同じキーで再送すれば二重に記録されない
  const [pending, setPending] = useState<{ kind: string; key: string } | null>(null);
  const punch = async (kind: string) => {
    const p = pending?.kind === kind ? pending : { kind, key: crypto.randomUUID() };
    setPending(p); setBusy(true); setError('');
    try { await api('/punch', { method: 'POST', body: { kind }, headers: { 'idempotency-key': p.key } }); setPending(null); await load(); }
    catch (err) { setError(err instanceof ApiError ? err.message : '通信できませんでした。もう一度同じボタンを押してください（二重には記録されません）'); if (err instanceof ApiError) { setPending(null); await load(); } }
    finally { setBusy(false); }
  };

  if (!authed) return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-4">
      <h1 className="mb-4 text-xl font-bold">打刻</h1>
      <form onSubmit={login} className="space-y-3">
        {([['clientCode', '会社コード', 'organization'], ['employeeCode', '社員番号', 'username']] as const).map(([k, l, ac]) => <label key={k} className="block text-sm">{l}<input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} autoComplete={ac} className="mt-1 w-full rounded border px-3 py-3 text-lg" /></label>)}
        <label className="block text-sm">暗証番号<input value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value })} type="password" inputMode="numeric" autoComplete="one-time-code" className="mt-1 w-full rounded border px-3 py-3 text-lg" /></label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="w-full rounded bg-blue-600 px-4 py-3 text-lg text-white disabled:opacity-50">ログイン</button>
      </form>
    </main>
  );
  return (
    <main className="mx-auto max-w-sm space-y-4 p-4">
      <h1 className="text-lg font-bold">{status ? `${status.employee.clientName} ${status.employee.name} さん` : '読み込み中…'}</h1>
      {error && <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      <div className="grid grid-cols-2 gap-3">
        {(['in', 'out', 'break_start', 'break_end'] as const).map((k) => <button key={k} disabled={busy || !status?.allowed.includes(k)} onClick={() => void punch(k)} className="rounded-lg bg-blue-600 py-6 text-xl text-white disabled:bg-slate-300">{LABEL[k]}</button>)}
      </div>
      <section aria-label="本日の打刻"><h2 className="text-sm font-bold">本日の打刻</h2><ul className="text-sm">{status?.punches.map((p) => <li key={p.id}>{hm(p.at)} {LABEL[p.kind]}</li>)}{status && status.punches.length === 0 && <li className="text-slate-500">まだありません</li>}</ul></section>
      <button type="button" className="text-sm underline" onClick={() => { tokenStore.set(null); setAuthed(false); }}>ログアウト</button>
    </main>
  );
}
