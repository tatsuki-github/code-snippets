import { useState } from 'react';
import { useAuth } from '../lib/AuthProvider';
import { useForm } from '../lib/useForm';
import { api } from '../api';

type Values = { email: string; password: string };

export function LoginPage() {
  const { login } = useAuth<never, Values>();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const form = useForm<Values>({
    initialValues: { email: '', password: '' },
    validate: (v) => ({
      ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? {} : { email: 'メールアドレスの形式が正しくありません' }),
      ...(v.password.length >= 10 ? {} : { password: '10文字以上で入力してください' }),
    }),
    onSubmit: async (v) => {
      if (mode === 'register') await api('/auth/register', { method: 'POST', body: v });
      await login(v);
    },
  });
  const { errors } = form;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-4">
      <h1 className="mb-4 text-xl font-bold">{mode === 'login' ? 'ログイン' : '新規登録'}</h1>
      <form onSubmit={form.handleSubmit} noValidate className="space-y-3">
        <label className="block text-sm">メールアドレス
          <input {...form.getFieldProps('email')} type="email" autoComplete="email" className="mt-1 w-full rounded border border-slate-300 px-3 py-2" />
          {errors.email && <span role="alert" className="text-xs text-red-600">{errors.email}</span>}
        </label>
        <label className="block text-sm">パスワード
          <input {...form.getFieldProps('password')} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" />
          {errors.password && <span role="alert" className="text-xs text-red-600">{errors.password}</span>}
        </label>
        {form.submitError && <p role="alert" className="text-sm text-red-600">{form.submitError}</p>}
        <button type="submit" disabled={form.isSubmitting} className="w-full rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{form.isSubmitting ? '処理中…' : mode === 'login' ? 'ログイン' : '登録してログイン'}</button>
      </form>
      <button type="button" className="mt-3 text-sm text-blue-700 underline" onClick={() => { form.reset(); setMode(mode === 'login' ? 'register' : 'login'); }}>{mode === 'login' ? 'アカウントを作成する' : 'ログインへ戻る'}</button>
    </main>
  );
}
