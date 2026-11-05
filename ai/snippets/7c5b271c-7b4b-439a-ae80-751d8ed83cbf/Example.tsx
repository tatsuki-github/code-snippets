import { useState } from "react";
import { Stepper } from "./Stepper";

const STEPS = [
  { label: "アカウント", description: "メールとパスワード" },
  { label: "プロフィール", description: "表示名" },
  { label: "確認" },
];

export default function Demo() {
  const [current, setCurrent] = useState(1);
  const btn = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-40";

  return (
    <div className="space-y-6">
      <Stepper steps={STEPS} current={current} onStepClick={setCurrent} />
      <Stepper steps={STEPS} current={current} orientation="vertical" />
      <div className="flex gap-2">
        <button className={btn} disabled={current === 0} onClick={() => setCurrent(current - 1)}>戻る</button>
        <button className={btn} disabled={current === STEPS.length} onClick={() => setCurrent(current + 1)}>次へ</button>
      </div>
    </div>
  );
}
