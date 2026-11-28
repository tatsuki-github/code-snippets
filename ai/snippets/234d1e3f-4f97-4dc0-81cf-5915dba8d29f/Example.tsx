import { useState } from "react";
import { MultiStepLoader } from "./MultiStepLoader";

const steps = [
  { text: "アカウントを確認しています" },
  { text: "ワークスペースを作成しています" },
  { text: "サンプルデータを読み込んでいます" },
  { text: "メンバーを招待しています" },
  { text: "準備ができました" },
];

export default function Demo() {
  const [loading, setLoading] = useState(false);
  return (
    <div className="p-6">
      <button
        type="button"
        onClick={() => setLoading(true)}
        className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
      >
        読み込みを開始
      </button>
      <MultiStepLoader
        label="ワークスペースの準備"
        steps={steps}
        loading={loading}
        duration={1200}
        loop={false}
        onClose={() => setLoading(false)}
      />
    </div>
  );
}
