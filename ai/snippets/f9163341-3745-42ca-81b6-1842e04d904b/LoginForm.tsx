/**
 * LoginForm — メール・パスワード・記憶チェック・SNS ログイン枠を持つログインフォーム
 *
 * 設計参考: shadcn/ui blocks(login), Material UI SignIn テンプレート
 * - 検証は送信時（空・メール形式）。onSubmit が Promise を返す間は送信中表示
 * - エラーはフィールド直下と全体メッセージ（サーバーエラー）に分けて表示
 */

import { FormEvent, ReactNode, useState } from "react";

interface LoginValues {
  email: string;
  password: string;
  remember: boolean;
}

interface LoginFormProps {
  onSubmit: (values: LoginValues) => Promise<void> | void;
  providers?: { label: string; icon?: ReactNode; onClick: () => void }[];
  onForgotPassword?: () => void;
  className?: string;
}

export function LoginForm({ onSubmit, providers = [], onForgotPassword, className = "" }: LoginFormProps) {
  const [values, setValues] = useState<LoginValues>({ email: "", password: "", remember: false });
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) next.email = "メールアドレスの形式が正しくありません";
    if (values.password.length === 0) next.password = "パスワードを入力してください"; // 長さの規則は登録側の責務。既存ユーザーの短いパスワードでもログインできるようにする
    setErrors(next);
    if (next.email || next.password) return;
    setBusy(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "ログインに失敗しました" });
    } finally {
      setBusy(false);
    }
  }

  const input = (bad?: string) => ["mt-1 block w-full rounded-md border px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2", bad ? "border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-blue-500 focus:ring-blue-500"].join(" ");

  return (
    <form onSubmit={submit} noValidate className={["w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm", className].join(" ")}>
      <h2 className="text-xl font-semibold text-slate-900">ログイン</h2>
      {errors.form && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {errors.form}
        </p>
      )}
      <label className="block text-sm font-medium text-slate-900">
        メールアドレス
        <input type="email" autoComplete="email" value={values.email} aria-invalid={Boolean(errors.email)} onChange={(e) => setValues({ ...values, email: e.target.value })} className={input(errors.email)} />
        {errors.email && <span className="mt-1 block text-xs font-normal text-red-600">{errors.email}</span>}
      </label>
      <label className="block text-sm font-medium text-slate-900">
        パスワード
        <input type="password" autoComplete="current-password" value={values.password} aria-invalid={Boolean(errors.password)} onChange={(e) => setValues({ ...values, password: e.target.value })} className={input(errors.password)} />
        {errors.password && <span className="mt-1 block text-xs font-normal text-red-600">{errors.password}</span>}
      </label>
      <div className="flex items-center justify-between text-sm">
        <label className="flex items-center gap-2 text-slate-700">
          <input type="checkbox" checked={values.remember} onChange={(e) => setValues({ ...values, remember: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
          ログイン状態を保持
        </label>
        {onForgotPassword && (
          <button type="button" onClick={onForgotPassword} className="text-blue-600 hover:underline">
            パスワードを忘れた方
          </button>
        )}
      </div>
      <button type="submit" disabled={busy} className="w-full rounded-md bg-blue-600 py-2 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-60">
        {busy ? "ログイン中…" : "ログイン"}
      </button>
      {providers.length > 0 && (
        <div className="space-y-2 border-t border-slate-200 pt-4">
          {providers.map((p) => (
            <button key={p.label} type="button" onClick={p.onClick} className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              {p.icon}
              {p.label}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
