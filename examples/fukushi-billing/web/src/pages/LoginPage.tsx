import { useAuth } from '../lib/AuthProvider';
import { useForm } from '../lib/useForm';

type Values = { email: string; password: string };
export function LoginPage() {
  const { login } = useAuth<never, Values>();
  const form = useForm<Values>({
    initialValues: { email: '', password: '' },
    validate: (v) => ({ ...(v.email ? {} : { email: 'メールアドレスを入力してください' }), ...(v.password ? {} : { password: 'パスワードを入力してください' }) }),
    onSubmit: async (v) => { await login(v); },
  });
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-4">
      <h1 className="mb-4 text-xl font-bold">スタッフログイン</h1>
      <form onSubmit={form.handleSubmit} noValidate className="space-y-3">
        <label className="block text-sm">メールアドレス<input {...form.getFieldProps('email')} type="email" autoComplete="username" className="mt-1 w-full rounded border px-3 py-2" />{form.errors.email && <span role="alert" className="text-xs text-red-600">{form.errors.email}</span>}</label>
        <label className="block text-sm">パスワード<input {...form.getFieldProps('password')} type="password" autoComplete="current-password" className="mt-1 w-full rounded border px-3 py-2" />{form.errors.password && <span role="alert" className="text-xs text-red-600">{form.errors.password}</span>}</label>
        {form.submitError && <p role="alert" className="text-sm text-red-600">{form.submitError}</p>}
        <button type="submit" disabled={form.isSubmitting} className="w-full rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">ログイン</button>
      </form>
    </main>
  );
}
