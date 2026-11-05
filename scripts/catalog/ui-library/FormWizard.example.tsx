import { useState } from "react";
import { FormWizard } from "./FormWizard";

export default function Example() {
  const [name, setName] = useState("");
  const [plan, setPlan] = useState("free");
  return (
    <div className="mx-auto max-w-lg p-4">
      <FormWizard
        onFinish={async () => { await new Promise((r) => setTimeout(r, 300)); console.log({ name, plan }); }}
        steps={[
          { id: "profile", title: "基本情報", validate: () => (name.trim() ? null : "お名前を入力してください"), content: <label className="block text-sm">お名前<input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label> },
          { id: "plan", title: "プラン選択", content: <select value={plan} onChange={(e) => setPlan(e.target.value)} className="w-full rounded border border-slate-300 px-3 py-2" aria-label="プラン"><option value="free">Free</option><option value="pro">Pro</option></select> },
          { id: "confirm", title: "確認", content: <dl className="text-sm"><dt className="text-slate-500">お名前</dt><dd>{name}</dd><dt className="mt-2 text-slate-500">プラン</dt><dd>{plan}</dd></dl> },
        ]}
      />
    </div>
  );
}
