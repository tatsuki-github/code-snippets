import { useEffect, useState } from 'react';
import { AuthProvider, RequireAuth, useAuth, type AuthApi } from './lib/AuthProvider';
import { DashboardLayout } from './lib/DashboardLayout';
import { clearQueryCache } from './lib/useQuery';
import { api, tokenStore, type Me } from './api';
import { LoginPage } from './pages/LoginPage';
import { CustomersPage } from './pages/CustomersPage';
import { InvoicesPage } from './pages/InvoicesPage';

type User = Me;
type Credentials = { email: string; password: string };

const authApi: AuthApi<User, Credentials> = {
  loadUser: async () => {
    if (!tokenStore.get()) return null;
    try {
      const { user } = await api<{ user: Omit<Me, 'roles'> }>('/auth/me');
      return { ...user, roles: [user.role] };
    } catch {
      tokenStore.set(null); // 期限切れ・無効なトークンは破棄する
      return null;
    }
  },
  login: async (c) => {
    const r = await api<{ accessToken: string; user: Omit<Me, 'roles'> }>('/auth/login', { method: 'POST', body: c });
    tokenStore.set(r.accessToken);
    return { ...r.user, roles: [r.user.role] };
  },
  logout: async () => { tokenStore.set(null); },
};

function useHash() {
  const [hash, setHash] = useState(() => location.hash || '#/customers');
  useEffect(() => {
    const on = () => setHash(location.hash || '#/customers');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

function Shell() {
  const { user, logout, refresh } = useAuth<User>();
  const hash = useHash();
  useEffect(() => {
    const on = () => void refresh();
    window.addEventListener('auth:expired', on);
    return () => window.removeEventListener('auth:expired', on);
  }, [refresh]);
  return (
    <DashboardLayout
      title="請求書管理"
      nav={[{ label: '顧客', href: '#/customers', active: hash.startsWith('#/customers') }, { label: '請求書', href: '#/invoices', active: hash.startsWith('#/invoices') }]}
      actions={<><span className="hidden text-sm text-slate-600 sm:inline">{user?.email}（{user?.role === 'admin' ? '管理者' : 'メンバー'}）</span><button type="button" className="rounded border border-slate-300 px-3 py-1 text-sm" onClick={() => void logout()}>ログアウト</button></>}
    >
      {hash.startsWith('#/invoices') ? <InvoicesPage /> : <CustomersPage isAdmin={user?.role === 'admin'} />}
    </DashboardLayout>
  );
}

export function App() {
  return (
    <AuthProvider api={authApi} onUserChange={() => clearQueryCache()}>
      <RequireAuth loading={<p className="p-6 text-slate-500">読み込み中…</p>} fallback={<LoginPage />}>
        <Shell />
      </RequireAuth>
    </AuthProvider>
  );
}
