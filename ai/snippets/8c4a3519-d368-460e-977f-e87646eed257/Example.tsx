import { useState } from "react";
import { RadioGroup } from "./RadioGroup";

export default function Demo() {
  const [plan, setPlan] = useState("pro");
  const [size, setSize] = useState("m");

  return (
    <div className="space-y-6">
      <RadioGroup
        legend="プラン"
        value={plan}
        onChange={setPlan}
        options={[
          { value: "free", label: "Free", description: "個人利用向け" },
          { value: "pro", label: "Pro", description: "チーム利用向け" },
          { value: "ent", label: "Enterprise", description: "準備中", disabled: true },
        ]}
      />
      <RadioGroup
        legend="サイズ"
        orientation="horizontal"
        value={size}
        onChange={setSize}
        options={[
          { value: "s", label: "S" },
          { value: "m", label: "M" },
          { value: "l", label: "L" },
        ]}
      />
      <p className="text-sm text-slate-500">選択: {plan} / {size}</p>
    </div>
  );
}
