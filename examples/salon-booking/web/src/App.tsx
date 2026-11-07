import { useEffect, useState } from 'react';
import { AuthProvider, RequireAuth, useAuth, type AuthApi } from './lib/AuthProvider';
import { DashboardLayout } from './lib/DashboardLayout';
import { clearQueryCache } from './lib/useQuery';
import { api, tokenStore, type Me } from './api';
import { LoginPage } from './pages/LoginPage';
import { BookingsPage } from './pages/BookingsPage';
import { CustomersPage } from './pages/CustomersPage';
import { SalesPage } from './pages/SalesPage';
import { BookPage, BookingStatusPage } from './pages/BookPage';

type Credentials = { email: string; password: string; otp?: string };
const authApi: AuthApi<Me, Credentials> = {
  loadUser: async () => {
    if (!tokenStore.get()) return null;
    try { const { user } = await api<{ user: Omit<Me, 'roles'> }>('/auth/me'); return { ...user, roles: [user.role] }; }
    catch { tokenStore.set(null); return null; }
  },
  login: async (c) => {
    const r = await api<{ accessToken: string; user: Omit<Me, 'roles'> }>('/auth/login', { method: 'POST', body: c });
    tokenStore.set(r.accessToken);
    return { ...r.user, roles: [r.user.role] };
  },
  logout: async () => { tokenStore.set(null); },
};

function useHash() {
  const [hash, setHash] = useState(() => location.hash || '#/bookings');
  useEffect(() => { const on = () => setHash(location.hash || '#/bookings'); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return hash;
}

function Shell() {
  const { user, logout, refresh } = useAuth<Me>();
  const hash = useHash();
  useEffect(() => { const on = () => void refresh(); window.addEventListener('auth:expired', on); return () => window.removeEventListener('auth:expired', on); }, [refresh]);
  const role = user!.role;
  const nav = [{ label: '予約', href: '#/bookings' }, { label: '顧客', href: '#/customers' }, ...(role === 'staff' ? [] : [{ label: '売上', href: '#/sales' }])].map((n) => ({ ...n, active: hash.startsWith(n.href) }));
  return (
    <DashboardLayout title="予約管理" nav={nav} actions={<><span className="hidden text-sm text-slate-600 sm:inline">{user?.email}</span><button type="button" className="rounded border border-slate-300 px-3 py-1 text-sm" onClick={() => void logout()}>ログアウト</button></>}>
      {user && role === 'owner' && !user.twoFactorEnabled && <p role="status" className="mb-3 rounded bg-amber-50 p-2 text-sm">オーナーは二要素認証の設定を推奨します（API: /api/auth/2fa/setup）。</p>}
      {hash.startsWith('#/customers') ? <CustomersPage /> : hash.startsWith('#/sales') && role !== 'staff' ? <SalesPage /> : <BookingsPage role={role} />}
    </DashboardLayout>
  );
}

export function App() {
  // お客様向けページ（ログイン不要）と、スタッフ向け管理画面を URL で分ける
  if (location.pathname === '/book') return <BookPage />;
  if (location.pathname === '/booking') return <BookingStatusPage />;
  return (
    <AuthProvider api={authApi} onUserChange={() => clearQueryCache()}>
      <RequireAuth loading={<p className="p-6 text-slate-500">読み込み中…</p>} fallback={<LoginPage />}><Shell /></RequireAuth>
    </AuthProvider>
  );
}
