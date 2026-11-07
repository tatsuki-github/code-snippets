import { useEffect, useState } from 'react';
import { AuthProvider, RequireAuth, useAuth, type AuthApi } from './lib/AuthProvider';
import { DashboardLayout } from './lib/DashboardLayout';
import { clearQueryCache } from './lib/useQuery';
import { api, tokenStore, type Me } from './api';
import { LoginPage } from './pages/LoginPage';
import { RecipientsPage } from './pages/RecipientsPage';
import { BillingPage } from './pages/BillingPage';

type Credentials = { email: string; password: string };
const authApi: AuthApi<Me, Credentials> = {
  loadUser: async () => { if (!tokenStore.get()) return null; try { const { user } = await api<{ user: Omit<Me, 'roles'> }>('/auth/me'); return { ...user, roles: [user.role] }; } catch { tokenStore.set(null); return null; } },
  login: async (c) => { const r = await api<{ accessToken: string; user: Omit<Me, 'roles'> }>('/auth/login', { method: 'POST', body: c }); tokenStore.set(r.accessToken); return { ...r.user, roles: [r.user.role] }; },
  logout: async () => { tokenStore.set(null); },
};
function useHash() { const [h, setH] = useState(() => location.hash || '#/billing'); useEffect(() => { const on = () => setH(location.hash || '#/billing'); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []); return h; }
function Shell() {
  const { user, logout, refresh } = useAuth<Me>();
  const hash = useHash();
  useEffect(() => { const on = () => void refresh(); window.addEventListener('auth:expired', on); return () => window.removeEventListener('auth:expired', on); }, [refresh]);
  const nav = [{ label: '月次請求', href: '#/billing' }, { label: '利用者', href: '#/recipients' }].map((n) => ({ ...n, active: hash.startsWith(n.href) }));
  return (
    <DashboardLayout title="相談支援 請求" nav={nav} actions={<><span className="hidden text-sm text-slate-600 sm:inline">{user?.email}</span><button type="button" className="rounded border px-3 py-1 text-sm" onClick={() => void logout()}>ログアウト</button></>}>
      {hash.startsWith('#/recipients') ? <RecipientsPage /> : <BillingPage meId={Number(user?.id)} />}
    </DashboardLayout>
  );
}
export function App() { return <AuthProvider api={authApi} onUserChange={() => clearQueryCache()}><RequireAuth loading={<p className="p-6 text-slate-500">読み込み中…</p>} fallback={<LoginPage />}><Shell /></RequireAuth></AuthProvider>; }
