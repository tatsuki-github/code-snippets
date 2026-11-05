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

export type Role = 'manager' | 'trainee';
export type Me = { id: string; email: string; role: Role; roles: string[] };
export type Turn = { idx: number; role: 'trainee' | 'customer'; text: string };
export type Result = { total: number; items: { id: string; label: string; weight: number; score: number; evidence: string; comment: string }[]; summary: string; strengths: string[]; improvements: string[]; advice: { itemId: string; label: string; text: string; grounded: boolean; cited: { title: string }[] }[] };
export type Session = { id: number; status: 'active' | 'scoring' | 'done'; turnCount: number; maxTurns: number; totalScore: number | null; turns: Turn[]; result: Result | null };
