import { useState } from "react";
import { FormMessage, ValidatedForm, ValidatorInput } from "./ValidatedForm";

const field =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-sm aria-[invalid=true]:border-red-500";

export default function Demo() {
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState("");
  return (
    <div className="grid max-w-3xl gap-8 text-sm text-slate-700 md:grid-cols-2">
      <ValidatedForm
        className="space-y-4"
        serverErrors={serverErrors}
        messages={{ valueMissing: "必須項目です。" }}
        validate={{
          confirm: (value, form) =>
            value !==
            (form.elements.namedItem("password") as HTMLInputElement).value
              ? "パスワードが一致しません。"
              : null,
        }}
        onSubmit={async (values) => {
          await new Promise((r) => setTimeout(r, 300));
          if (values.email === "taken@example.com") {
            setServerErrors({ email: "このメールアドレスは登録済みです。" });
            setDone("");
            return;
          }
          setServerErrors({});
          setDone(`${String(values.name)} さんを登録しました。`);
        }}
      >
        <div className="space-y-1">
          <label htmlFor="vf-name" className="font-medium">
            お名前
          </label>
          <input
            id="vf-name"
            name="name"
            required
            minLength={2}
            placeholder="山田 太郎"
            className={field}
          />
          <FormMessage name="name" />
        </div>
        <div className="space-y-1">
          <label htmlFor="vf-email" className="font-medium">
            メールアドレス
          </label>
          <input
            id="vf-email"
            name="email"
            type="email"
            required
            placeholder="taken@example.com で重複エラー"
            className={field}
          />
          <FormMessage name="email" match="typeMismatch">
            「@」を含むメールアドレスを入力してください。
          </FormMessage>
          <FormMessage name="email" match="valueMissing" />
          <FormMessage name="email" match="server" />
        </div>
        <div className="space-y-1">
          <label htmlFor="vf-pass" className="font-medium">
            パスワード（8 文字以上）
          </label>
          <input
            id="vf-pass"
            name="password"
            type="password"
            required
            minLength={8}
            className={field}
          />
          <FormMessage name="password" />
        </div>
        <div className="space-y-1">
          <label htmlFor="vf-confirm" className="font-medium">
            パスワード（確認）
          </label>
          <input
            id="vf-confirm"
            name="confirm"
            type="password"
            required
            className={field}
          />
          <FormMessage name="confirm" />
        </div>
        <FormMessage name="_form" />
        <button
          type="submit"
          className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
        >
          登録する
        </button>
        {done && (
          <p role="status" className="text-emerald-700">
            {done}
          </p>
        )}
      </ValidatedForm>
      <div className="space-y-2">
        <label htmlFor="vf-site" className="font-medium">
          Web サイト（触った後だけ検証）
        </label>
        <ValidatorInput
          id="vf-site"
          type="url"
          required
          placeholder="https://example.com"
          hint="https:// から始まる URL を入力してください。"
        />
        <label htmlFor="vf-zip" className="block pt-2 font-medium">
          郵便番号
        </label>
        <ValidatorInput
          id="vf-zip"
          inputMode="numeric"
          pattern="\d{3}-?\d{4}"
          placeholder="123-4567"
          hint="7 桁の数字（ハイフン可）で入力してください。"
        />
      </div>
    </div>
  );
}
