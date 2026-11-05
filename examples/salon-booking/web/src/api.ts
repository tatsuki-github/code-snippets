const TOKEN_KEY = 'token';
export const tokenStore = {
  get: () => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t: string | null) => { try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch { /* 保存できない環境でも動作する */ } },
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string>; signal?: AbortSignal } = {}): Promise<T> {
  const headers: Record<string, string> = { ...init.headers };
  const token = tokenStore.get();
  if (token) headers.authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), signal: init.signal });
  if (res.status === 204) return undefined as T;
  if (res.status === 401 && !path.startsWith('/auth/')) {
    tokenStore.set(null); // 期限切れ: 画面側（App）が未ログイン状態へ戻す
    window.dispatchEvent(new Event('auth:expired'));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string; details?: unknown } }).error;
    throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? `HTTP ${res.status}`, e?.details);
  }
  return data as T;
}

export type Role = 'owner' | 'manager' | 'staff';
export type Me = { id: string; email: string; role: Role; roles: string[]; twoFactorEnabled?: boolean };
export type Customer = { id: string; version: number; name: string; kana: string; phone: string; email: string | null; note: string };
export type Booking = { id: number; code: string; status: string; startsAt: string; priceYen: number; refundStatus: string; shopName: string; menuName: string; customerName: string; customerPhone: string; version: number };
export const yen = (n: number) => `¥${n.toLocaleString('ja-JP')}`;
export const STATUS: Record<string, string> = { pending_payment: '決済待ち', confirmed: '確定', cancelled: 'キャンセル', completed: '来店済み', no_show: '無断欠席' };
export const jst = (iso: string) => new Date(iso).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
