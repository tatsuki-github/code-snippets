import { useForm } from "./useForm";

type Values = { email: string; message: string; agree: boolean };

export default function Example() {
  const form = useForm<Values>({
    initialValues: { email: "", message: "", agree: false },
    validate: (v) => ({
      ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? {} : { email: "メールアドレスの形式が正しくありません" }),
      ...(v.message.trim().length >= 10 ? {} : { message: "10文字以上で入力してください" }),
      ...(v.agree ? {} : { agree: "同意が必要です" }),
    }),
    onSubmit: async (v) => { await new Promise((r) => setTimeout(r, 500)); console.log("送信", v); form.reset(); },
  });
  const { errors } = form;

  return (
    <form onSubmit={form.handleSubmit} noValidate className="mx-auto max-w-md space-y-3 p-4">
      <label className="block text-sm">メールアドレス
        <input {...form.getFieldProps("email")} type="email" className="mt-1 w-full rounded border border-slate-300 px-3 py-2" />
        {errors.email && <span role="alert" className="text-xs text-red-600">{errors.email}</span>}
      </label>
      <label className="block text-sm">お問い合わせ内容
        <textarea {...form.getFieldProps("message")} rows={4} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" />
        {errors.message && <span role="alert" className="text-xs text-red-600">{errors.message}</span>}
      </label>
      <label className="flex items-center gap-2 text-sm"><input {...form.getFieldProps("agree")} type="checkbox" />利用規約に同意する</label>
      {errors.agree && <p role="alert" className="text-xs text-red-600">{errors.agree}</p>}
      {form.submitError && <p role="alert" className="text-sm text-red-600">{form.submitError}</p>}
      <button type="submit" disabled={form.isSubmitting} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{form.isSubmitting ? "送信中…" : "送信"}</button>
    </form>
  );
}
