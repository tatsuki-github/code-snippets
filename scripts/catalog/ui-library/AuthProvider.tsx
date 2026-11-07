import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/** 認証状態の Context と、ログイン必須/ロール必須の表示ガード。ルーターには依存しない（未ログイン時の表示は fallback で渡す）。表示の出し分けであり、権限チェックは必ずサーバーでも行うこと。 */
export type AuthUser = { id: string; roles?: string[] };
export type AuthStatus = "loading" | "authenticated" | "anonymous";
export type AuthApi<U extends AuthUser, C> = {
  /** 起動時にセッションからユーザーを復元する（未ログインなら null）。 */
  loadUser: () => Promise<U | null>;
  login: (credentials: C) => Promise<U>;
  logout: () => Promise<void>;
};
type AuthContextValue<U extends AuthUser, C> = { user: U | null; status: AuthStatus; login: (c: C) => Promise<U>; logout: () => Promise<void>; refresh: () => Promise<void> };

const AuthContext = createContext<AuthContextValue<AuthUser, unknown> | null>(null);

/**
 * onUserChange: ログイン中の利用者が変わったとき（ログイン・ログアウト・別の人への切り替え）に呼ばれる。起動時の最初の復元では呼ばれない。
 * 画面のデータ取得キャッシュは必ずここで消すこと（例: onUserChange={() => clearQueryCache()}）。消さないと、同じタブで次にログインした人に前の人のデータが見える。
 */
export function AuthProvider<U extends AuthUser, C>({ api, children, onUserChange }: { api: AuthApi<U, C>; children: ReactNode; onUserChange?: (user: U | null) => void }) {
  const [user, setUser] = useState<U | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const apiRef = useRef(api);
  apiRef.current = api;
  const settledId = useRef<string | null | undefined>(undefined); // undefined: まだ最初の復元が終わっていない
  const onChangeRef = useRef(onUserChange);
  onChangeRef.current = onUserChange;
  const seq = useRef(0); // 古い応答（遅れて返ったログイン前の loadUser など）で状態を上書きしない

  const refresh = useCallback(async () => {
    const my = ++seq.current;
    try {
      const u = await apiRef.current.loadUser();
      if (my !== seq.current) return;
      setUser(u);
      setStatus(u ? "authenticated" : "anonymous");
    } catch {
      if (my !== seq.current) return;
      setUser(null);
      setStatus("anonymous");
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (status === "loading") return;
    const id = user?.id ?? null;
    const prev = settledId.current;
    settledId.current = id;
    if (prev !== undefined && prev !== id) onChangeRef.current?.(user);
  }, [user, status]);

  const login = useCallback(async (c: C) => {
    const u = await apiRef.current.login(c); // 失敗時は例外をそのまま呼び出し元（フォーム）へ
    seq.current++;
    setUser(u);
    setStatus("authenticated");
    return u;
  }, []);
  const logout = useCallback(async () => {
    try {
      await apiRef.current.logout();
    } catch {
      /* 通信に失敗しても画面上はログアウトする（Cookie の失効はサーバーのセッション期限に任せる） */
    }
    seq.current++;
    setUser(null);
    setStatus("anonymous");
  }, []);

  const value = useMemo(() => ({ user, status, login, logout, refresh }), [user, status, login, logout, refresh]);
  return <AuthContext.Provider value={value as AuthContextValue<AuthUser, unknown>}>{children}</AuthContext.Provider>;
}

export function useAuth<U extends AuthUser = AuthUser, C = unknown>(): AuthContextValue<U, C> {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth は AuthProvider の内側で使ってください");
  return ctx as unknown as AuthContextValue<U, C>;
}

export type RequireAuthProps = {
  /** いずれかのロールを持つユーザーのみ表示する。 */
  roles?: string[];
  /** 読み込み中の表示。 */
  loading?: ReactNode;
  /** 未ログイン時の表示（例: <Navigate to="/login" /> やログインフォーム）。 */
  fallback: ReactNode;
  /** ログイン済みだがロールが足りないときの表示。 */
  forbidden?: ReactNode;
  children: ReactNode;
};
export function RequireAuth({ roles, loading = null, fallback, forbidden = <p role="alert">この操作を行う権限がありません。</p>, children }: RequireAuthProps) {
  const { user, status } = useAuth();
  if (status === "loading") return <>{loading}</>;
  if (!user) return <>{fallback}</>;
  if (roles && !roles.some((r) => user.roles?.includes(r))) return <>{forbidden}</>;
  return <>{children}</>;
}
