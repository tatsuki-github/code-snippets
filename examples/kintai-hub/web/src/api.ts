const TOKEN_KEY = location.pathname.startsWith('/punch') ? 'employee-token' : 'token';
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

export type Role = 'admin' | 'operator';
export type Me = { id: string; email: string; role: Role; roles: string[] };
export type Client = { id: string; version: number; code: string; name: string };
export type MonthRow = { employeeId: number; code: string; name: string; workDays: number; workMinutes: number; nightMinutes: number; overtimeMinutes: number; overtimeOver60Minutes: number; legalHolidayMinutes: number; issueDays: number };
export type DocRow = { id: number; title: string; fileName: string; status: string; clientCode: string; employeeCode: string; employeeName: string; uploadedBy: number };
export const hhmm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
export const hm = (iso: string) => new Date(iso).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
