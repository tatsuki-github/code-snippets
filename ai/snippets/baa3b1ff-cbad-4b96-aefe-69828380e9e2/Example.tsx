import { AuthProvider, RequireAuth, useAuth, type AuthApi, type AuthUser } from "./AuthProvider";

type User = AuthUser & { email: string };
const api: AuthApi<User, { email: string; password: string }> = {
  loadUser: async () => { const r = await fetch("/api/auth/me", { credentials: "include" }); return r.ok ? ((await r.json()).user as User) : null; },
  login: async (c) => { const r = await fetch("/api/auth/login", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(c) }); if (!r.ok) throw new Error("メールアドレスまたはパスワードが正しくありません"); return (await r.json()).user as User; },
  logout: async () => { await fetch("/api/auth/logout", { method: "POST", credentials: "include" }); },
};

// API が 401（トークン期限切れ）を返したら、取得側で refresh() を呼んで未ログイン状態に戻す:
//   const { refresh } = useAuth(); ... catch (e) { if (e.status === 401) await refresh(); }
// アクセストークンのみの認証 API（authApi.ts）は期限（既定 15 分）が来るとログインし直しになる。長く使わせる場合はリフレッシュトークンを別途実装する。

function Header() {
  const { user, logout } = useAuth<User>();
  return <header className="flex justify-between p-3"><span>{user?.email}</span><button onClick={() => void logout()}>ログアウト</button></header>;
}

export default function Example() {
  return (
    <AuthProvider api={api}>
      <RequireAuth loading={<p>読み込み中…</p>} fallback={<p>ログインしてください</p>}>
        <Header />
        <RequireAuth roles={["admin"]} fallback={null} forbidden={<p>管理者のみ利用できます</p>}>
          <p>管理者向け画面</p>
        </RequireAuth>
      </RequireAuth>
    </AuthProvider>
  );
}
