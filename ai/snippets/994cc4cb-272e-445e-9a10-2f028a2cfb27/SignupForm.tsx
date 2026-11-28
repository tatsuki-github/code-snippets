/**
 * SignupForm — 名前・メール・パスワードと SNS ボタンの会員登録フォーム
 *
 * 設計参考: Aceternity Signup Form
 * - 入力の検証は純粋関数 validateSignup（必須・メール形式・パスワード 8 文字以上で英字と数字を含む）
 * - エラーは送信時と、一度触った欄のフォーカスが外れたときに出す。aria-invalid / aria-describedby で欄と結ぶ
 * - onSubmit が Promise を返す間は「登録中…」にしてボタンを無効化（aria-busy）。失敗は role="alert" で伝える
 * - フォーカス中の欄は下線がグラデーションで光る（装飾、reduced-motion では遷移なし）
 */

import { FormEvent, ReactNode, useId, useState } from "react";

export interface SignupValues {
  lastName: string;
  firstName: string;
  email: string;
  password: string;
}
export type SignupErrors = Partial<Record<keyof SignupValues, string>>;

/** 入力値の検証。エラーがなければ空のオブジェクト */
export function validateSignup(v: SignupValues): SignupErrors {
  const e: SignupErrors = {};
  if (!v.lastName.trim()) e.lastName = "姓を入力してください";
  if (!v.firstName.trim()) e.firstName = "名を入力してください";
  if (!v.email.trim()) e.email = "メールアドレスを入力してください";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim()))
    e.email = "メールアドレスの形式が正しくありません";
  if (!v.password) e.password = "パスワードを入力してください";
  else if (v.password.length < 8)
    e.password = "パスワードは 8 文字以上にしてください";
  else if (!/[A-Za-z]/.test(v.password) || !/\d/.test(v.password))
    e.password = "英字と数字の両方を含めてください";
  return e;
}

export interface SignupSocial {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
}

interface SignupFormProps {
  title?: ReactNode;
  description?: ReactNode;
  onSubmit: (values: SignupValues) => void | Promise<void>;
  socials?: SignupSocial[];
  submitLabel?: string;
  className?: string;
}

const EMPTY: SignupValues = {
  lastName: "",
  firstName: "",
  email: "",
  password: "",
};

export function SignupForm({
  title = "アカウント登録",
  description,
  onSubmit,
  socials = [],
  submitLabel = "登録する",
  className = "",
}: SignupFormProps) {
  const id = useId();
  const [values, setValues] = useState<SignupValues>(EMPTY);
  const [touched, setTouched] = useState<
    Partial<Record<keyof SignupValues, boolean>>
  >({});
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const errors = validateSignup(values);
  const shown = (k: keyof SignupValues) =>
    submitted || touched[k] ? errors[k] : undefined;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setFailure(null);
    if (Object.keys(errors).length) {
      const first = (Object.keys(errors) as (keyof SignupValues)[])[0];
      e.currentTarget
        .querySelector<HTMLInputElement>(`[name="${first}"]`)
        ?.focus();
      return;
    }
    setPending(true);
    try {
      await onSubmit(values);
      setDone(true);
    } catch (err) {
      setFailure(
        err instanceof Error && err.message
          ? err.message
          : "登録に失敗しました。時間をおいてもう一度お試しください。",
      );
    } finally {
      setPending(false);
    }
  };

  const field = (
    name: keyof SignupValues,
    label: string,
    type: string,
    autoComplete: string,
    placeholder: string,
    hint?: string,
  ) => {
    const err = shown(name);
    const fid = `${id}-${name}`;
    const describedBy =
      [err ? `${fid}-err` : "", hint ? `${fid}-hint` : ""]
        .filter(Boolean)
        .join(" ") || undefined;
    return (
      <div className="space-y-1.5">
        <label htmlFor={fid} className="text-sm font-medium text-slate-800">
          {label}
        </label>
        <div className="group relative">
          <input
            id={fid}
            name={name}
            type={type}
            autoComplete={autoComplete}
            placeholder={placeholder}
            value={values[name]}
            disabled={pending}
            aria-invalid={err ? true : undefined}
            aria-describedby={describedBy}
            onChange={(e) =>
              setValues((v) => ({ ...v, [name]: e.target.value }))
            }
            onBlur={() => setTouched((t) => ({ ...t, [name]: true }))}
            className={[
              "peer h-10 w-full rounded-md border bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none disabled:opacity-60",
              err ? "border-red-400" : "border-slate-200",
            ].join(" ")}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 -bottom-px h-px scale-x-0 bg-gradient-to-r from-transparent via-sky-500 to-transparent opacity-0 transition duration-300 peer-focus:scale-x-100 peer-focus:opacity-100 motion-reduce:transition-none"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 -bottom-px h-px scale-x-0 bg-gradient-to-r from-transparent via-indigo-500 to-transparent opacity-0 blur-sm transition duration-300 peer-focus:scale-x-100 peer-focus:opacity-100 motion-reduce:transition-none"
          />
        </div>
        {hint && !err && (
          <p id={`${fid}-hint`} className="text-xs text-slate-500">
            {hint}
          </p>
        )}
        {err && (
          <p id={`${fid}-err`} className="text-xs text-red-600">
            {err}
          </p>
        )}
      </div>
    );
  };

  if (done) {
    return (
      <div
        role="status"
        className={[
          "mx-auto max-w-md rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center text-emerald-900",
          className,
        ].join(" ")}
      >
        <p className="font-semibold">登録が完了しました</p>
        <p className="mt-1 text-sm">
          確認メールを {values.email} に送りました。
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-labelledby={`${id}-title`}
      aria-busy={pending || undefined}
      className={[
        "mx-auto w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm",
        className,
      ].join(" ")}
    >
      <div>
        <h2 id={`${id}-title`} className="text-xl font-bold text-slate-900">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {field("lastName", "姓", "text", "family-name", "山田")}
        {field("firstName", "名", "text", "given-name", "太郎")}
      </div>
      {field("email", "メールアドレス", "email", "email", "taro@example.com")}
      {field(
        "password",
        "パスワード",
        "password",
        "new-password",
        "••••••••",
        "8 文字以上、英字と数字を含めてください",
      )}
      {failure && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {failure}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="group/btn relative h-10 w-full overflow-hidden rounded-md bg-gradient-to-br from-slate-900 to-slate-700 text-sm font-semibold text-white shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:opacity-70"
      >
        {pending ? "登録中…" : `${submitLabel} →`}
      </button>
      {socials.length > 0 && (
        <>
          <div
            className="flex items-center gap-3 text-xs text-slate-400"
            role="separator"
            aria-label="または"
          >
            <span className="h-px flex-1 bg-slate-200" />
            または
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <div className="grid gap-2">
            {socials.map((s) => (
              <button
                key={s.label}
                type="button"
                disabled={pending}
                onClick={s.onClick}
                className="flex h-10 items-center justify-center gap-2 rounded-md border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60"
              >
                {s.icon && (
                  <span aria-hidden="true" className="[&>svg]:h-4 [&>svg]:w-4">
                    {s.icon}
                  </span>
                )}
                {s.label}
              </button>
            ))}
          </div>
        </>
      )}
    </form>
  );
}
