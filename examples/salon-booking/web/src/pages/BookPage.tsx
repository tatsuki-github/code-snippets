import { useState } from 'react';
import { useQuery } from '../lib/useQuery';
import { useForm } from '../lib/useForm';
import { api, yen } from '../api';

type Catalog = { shops: { id: number; name: string }[]; menus: { id: number; name: string; durationMin: number; priceYen: number }[] };
type Values = { name: string; kana: string; phone: string; email: string };

/** お客様向けの予約ページ（/book）。ログイン不要。金額は常にサーバー側のメニュー価格で決まる。 */
export function BookPage() {
  const cat = useQuery('catalog', (signal) => api<Catalog>('/public/catalog', { signal }));
  const [shopId, setShopId] = useState(0);
  const [menuId, setMenuId] = useState(0);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [key] = useState(() => crypto.randomUUID()); // 二重送信（連打・再読み込み）しても同じ予約になる
  const slots = useQuery(`slots:${shopId}:${menuId}:${date}`, (signal) => api<{ slots: { time: string; remaining: number }[] }>(`/public/slots?shopId=${shopId}&menuId=${menuId}&date=${date}`, { signal }), { enabled: !!(shopId && menuId && date) });
  const form = useForm<Values>({
    initialValues: { name: '', kana: '', phone: '', email: '' },
    validate: (v) => ({ ...(v.name.trim() ? {} : { name: '氏名を入力してください' }), ...(v.kana.trim() ? {} : { kana: 'フリガナを入力してください' }), ...(v.phone.replace(/\D/g, '').length >= 10 ? {} : { phone: '電話番号を入力してください' }) }),
    onSubmit: async (v) => {
      if (!time) throw new Error('日時を選んでください');
      const r = await api<{ checkoutUrl: string | null; manageUrl: string }>('/public/bookings', { method: 'POST', headers: { 'idempotency-key': key }, body: { shopId, menuId, startsAt: `${date}T${time}`, ...v, email: v.email || undefined } });
      location.href = r.checkoutUrl ?? r.manageUrl;
    },
  });
  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="text-xl font-bold">ご予約</h1>
      <label className="block text-sm">店舗<select value={shopId} onChange={(e) => { setShopId(+e.target.value); setTime(''); }} className="mt-1 w-full rounded border px-3 py-2"><option value={0}>選択してください</option>{cat.data?.shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="block text-sm">メニュー<select value={menuId} onChange={(e) => { setMenuId(+e.target.value); setTime(''); }} className="mt-1 w-full rounded border px-3 py-2"><option value={0}>選択してください</option>{cat.data?.menus.map((m) => <option key={m.id} value={m.id}>{m.name}（{m.durationMin}分・{yen(m.priceYen)} 税込）</option>)}</select></label>
      <label className="block text-sm">日付<input type="date" value={date} onChange={(e) => { setDate(e.target.value); setTime(''); }} className="mt-1 w-full rounded border px-3 py-2" /></label>
      {date && shopId > 0 && menuId > 0 && (slots.data?.slots.length === 0 ? <p className="text-sm text-slate-600">この日は空きがありません。</p> : <div role="group" aria-label="時間" className="flex flex-wrap gap-2">{slots.data?.slots.map((s) => <button key={s.time} type="button" aria-pressed={time === s.time} onClick={() => setTime(s.time)} className={`rounded border px-3 py-1 text-sm ${time === s.time ? 'bg-blue-600 text-white' : ''}`}>{s.time}</button>)}</div>)}
      <form onSubmit={form.handleSubmit} noValidate className="space-y-3">
        {(['name', 'kana', 'phone', 'email'] as const).map((k) => <label key={k} className="block text-sm">{{ name: 'お名前', kana: 'フリガナ', phone: '電話番号', email: 'メール（任意）' }[k]}<input {...form.getFieldProps(k)} className="mt-1 w-full rounded border px-3 py-2" />{form.errors[k] && <span role="alert" className="text-xs text-red-600">{form.errors[k]}</span>}</label>)}
        {form.submitError && <p role="alert" className="text-sm text-red-600">{form.submitError}</p>}
        <button type="submit" disabled={form.isSubmitting || !time} className="w-full rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{form.isSubmitting ? '処理中…' : '決済へ進む'}</button>
      </form>
    </main>
  );
}

/** 予約確認・キャンセルページ（/booking?code=...&token=...）。 */
export function BookingStatusPage() {
  const p = new URLSearchParams(location.search);
  const code = p.get('code') ?? '', token = p.get('token') ?? '';
  const b = useQuery(`booking:${code}`, (signal) => api<{ status: string; startsAt: string; shop: string; menu: string; priceYen: number; canCancel: boolean; refundStatus: string }>(`/public/bookings/${code}?token=${encodeURIComponent(token)}`, { signal }), { staleMs: 0 });
  const [msg, setMsg] = useState('');
  const cancel = async () => { if (!confirm('キャンセルしますか？')) return; try { await api(`/public/bookings/${code}/cancel`, { method: 'POST', body: { token } }); setMsg('キャンセルしました。'); location.reload(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <main className="mx-auto max-w-lg space-y-3 p-4">
      <h1 className="text-xl font-bold">ご予約の確認</h1>
      {b.error ? <p role="alert">予約が見つかりません。</p> : b.data && <><p>予約番号: <strong>{code}</strong></p><p>{b.data.shop} / {b.data.menu} / {yen(b.data.priceYen)}</p><p>状態: {b.data.status === 'confirmed' ? '確定' : b.data.status === 'pending_payment' ? '決済確認中' : b.data.status === 'cancelled' ? 'キャンセル済み' : b.data.status}</p>{b.data.canCancel && <button type="button" onClick={() => void cancel()} className="rounded border px-3 py-2 text-sm">キャンセルする</button>}</>}
      {msg && <p role="alert">{msg}</p>}
    </main>
  );
}
