import { useState } from "react";
import { Fieldset, FormField } from "./FormField";

export default function Demo() {
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState("");
  const [touched, setTouched] = useState(false);
  const emailError = touched && !/^[^@\s]+@[^@\s]+$/.test(email) ? "メールアドレスの形式で入力してください" : undefined;
  const input = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm aria-[invalid=true]:border-red-500";
  return (
    <form className="max-w-xl space-y-5" onSubmit={(e) => e.preventDefault()}>
      <FormField label="メールアドレス" required description="ログインに使います" error={emailError}>
        {(p) => <input {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched(true)} className={input} />}
      </FormField>
      <FormField label="部署" optional orientation="horizontal">
        {(p) => (
          <select {...p} className={input} defaultValue="">
            <option value="">選択してください</option>
            <option>営業部</option>
            <option>開発部</option>
          </select>
        )}
      </FormField>
      <Fieldset legend="プラン" required error={touched && !plan ? "プランを選んでください" : undefined}>
        {["無料", "スタンダード", "プレミアム"].map((p) => (
          <label key={p} className="flex items-center gap-2 text-sm">
            <input type="radio" name="plan" value={p} checked={plan === p} onChange={() => setPlan(p)} />
            {p}
          </label>
        ))}
      </Fieldset>
    </form>
  );
}
