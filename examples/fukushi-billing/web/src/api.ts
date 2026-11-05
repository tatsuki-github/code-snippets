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

export type Role = 'admin' | 'staff';
export type Me = { id: string; email: string; role: Role; roles: string[] };
export type Recipient = { id: number; certNo: string; name: string; kana: string; municipality: string; decisionFrom: string; decisionTo: string; status: string };
export type Issue = { recipientId: number | null; level: 'error' | 'warning'; code: string; message: string; name: string };
export type Billing = { month: string; status: 'draft' | 'confirmed'; totalYen: number; claimYen: number; errors: number; warnings: number; createdBy: number; recipients: { recipientId: number; name: string; units: number; amountYen: number; copayYen: number; claimYen: number }[]; issues: Issue[] };
export const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
/** ファイルのバイト列をそのまま送る（取り込み API）。 */
export async function upload<T>(path: string, file: File): Promise<T> {
  const res = await fetch(`/api${path}`, { method: 'POST', headers: { authorization: `Bearer ${tokenStore.get()}`, 'content-type': 'application/octet-stream' }, body: await file.arrayBuffer() });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, j?.error?.code ?? 'error', j?.error?.message ?? `HTTP ${res.status}`, j?.error?.details);
  return j as T;
}
