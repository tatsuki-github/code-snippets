import { useEffect, useRef, useState } from 'react';
import { api, ApiError, tokenStore, type Result, type Session } from '../api';
import { readSse } from '../lib/sse';

type Item = { id: number; title: string; difficulty: number; objective: string; maxTurns: number };

/** 応対練習: シナリオを選ぶ → お客様役と会話（返答は流れて表示）→ 終了して採点。 */
export function TrainPage() {
  const [catalog, setCatalog] = useState<Item[]>([]);
  const [ses, setSes] = useState<Session | null>(null);
  const [text, setText] = useState('');
  const [live, setLive] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => { void api<{ items: Item[] }>('/catalog').then((r) => setCatalog(r.items)).catch((e: Error) => setError(e.message)); return () => abort.current?.abort(); }, []);
  const reload = async (id: number) => setSes(await api<Session>(`/sessions/${id}`));

  const start = async (scenarioId: number) => { setError(''); try { setSes(await api<Session>('/sessions', { method: 'POST', body: { scenarioId } })); } catch (e) { setError((e as Error).message); } };
  const send = async () => {
    if (!ses || !text.trim() || busy) return;
    setBusy(true); setError(''); setLive('');
    const ctrl = new AbortController(); abort.current = ctrl;
    try {
      const res = await fetch(`/api/sessions/${ses.id}/turns`, { method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenStore.get()}` }, body: JSON.stringify({ text, turnNo: ses.turnCount + 1 }) });
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new ApiError(res.status, j?.error?.code ?? 'error', j?.error?.message ?? `HTTP ${res.status}`); }
      for await (const m of readSse(res.body!)) {
        const d = JSON.parse(m.data) as { text?: string; message?: string };
        if (m.event === 'delta') setLive((x) => x + (d.text ?? ''));
        else if (m.event === 'replace') setLive(d.text ?? '');
        else if (m.event === 'error') throw new Error(d.message);
      }
      setText(''); setLive(''); await reload(ses.id);
    } catch (e) { if ((e as Error).name !== 'AbortError') { setError((e as Error).message); setLive(''); await reload(ses.id).catch(() => undefined); } }
    finally { setBusy(false); }
  };
  const finish = async () => { if (!ses) return; setBusy(true); setError(''); try { setSes(await api<Session>(`/sessions/${ses.id}/finish`, { method: 'POST', body: {} })); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };

  if (!ses) return (
    <div className="space-y-4"><h1 className="text-xl font-bold">練習するシナリオ</h1>
      {error && <p role="alert" className="text-red-600">{error}</p>}
      <ul className="space-y-3">{catalog.map((c) => <li key={c.id} className="rounded border bg-white p-4"><h2 className="font-bold">{c.title}　{'★'.repeat(c.difficulty)}</h2><p className="text-sm text-slate-600">目標: {c.objective}（最大{c.maxTurns}回）</p><button type="button" onClick={() => void start(c.id)} className="mt-2 rounded bg-blue-600 px-4 py-2 text-white">始める</button></li>)}{catalog.length === 0 && <li className="text-slate-500">練習できるシナリオがありません</li>}</ul></div>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-xl font-bold">応対練習</h1><button type="button" className="text-sm underline" onClick={() => { setSes(null); setText(''); }}>シナリオ一覧へ</button></div>
      <ol aria-label="会話" className="space-y-2">
        {ses.turns.map((t) => <li key={t.idx} className={`max-w-[85%] rounded-lg p-3 text-sm ${t.role === 'customer' ? 'bg-slate-100' : 'ml-auto bg-blue-100'}`}><span className="block text-xs text-slate-500">{t.role === 'customer' ? 'お客様' : 'あなた'}</span>{t.text}</li>)}
        {live && <li className="max-w-[85%] rounded-lg bg-slate-100 p-3 text-sm" aria-live="polite"><span className="block text-xs text-slate-500">お客様</span>{live}</li>}
      </ol>
      {error && <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      {ses.status === 'active' ? (
        <div className="space-y-2">
          <textarea aria-label="あなたの発言" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={3} disabled={busy || ses.turnCount >= ses.maxTurns} placeholder="お客様に話しかけてください（実際の個人情報は入力しないでください）" className="w-full rounded border px-3 py-2" />
          <div className="flex gap-3"><button type="button" disabled={busy || !text.trim() || ses.turnCount >= ses.maxTurns} onClick={() => void send()} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{busy ? '応答を待っています…' : '送信'}</button>
            <button type="button" disabled={busy || ses.turnCount < 2} onClick={() => void finish()} className="rounded border px-4 py-2 disabled:opacity-50">終了して採点（{ses.turnCount}/{ses.maxTurns}）</button></div>
        </div>
      ) : ses.status === 'done' && ses.result ? <ResultView r={ses.result} /> : <p>採点中です…</p>}
    </div>
  );
}

function ResultView({ r }: { r: Result }) {
  return (
    <section aria-label="採点結果" className="space-y-3 rounded border bg-white p-4">
      <h2 className="text-lg font-bold">結果: {r.total}点</h2><p className="text-sm">{r.summary}</p>
      <table className="w-full text-sm"><thead><tr className="text-left"><th>項目</th><th>点</th><th>根拠・コメント</th></tr></thead><tbody>{r.items.map((i) => <tr key={i.id} className="align-top"><td>{i.label}</td><td>{i.score}/5</td><td>{i.evidence && <q className="block text-slate-600">{i.evidence}</q>}{i.comment}</td></tr>)}</tbody></table>
      {r.advice.length > 0 && <div><h3 className="font-bold">次の一歩</h3><ul className="list-disc pl-5 text-sm">{r.advice.map((a) => <li key={a.itemId}><strong>{a.label}</strong>: {a.text}{a.cited.length > 0 && <span className="text-slate-500">（{a.cited.map((c) => c.title).join('、')}）</span>}{!a.grounded && <span className="text-amber-700">（マニュアルの裏付けなし）</span>}</li>)}</ul></div>}
    </section>
  );
}
