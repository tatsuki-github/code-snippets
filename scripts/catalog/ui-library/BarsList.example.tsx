import { useState } from "react";
import { BarsList } from "./BarsList";

export default function Demo() {
  const [picked, setPicked] = useState("");
  return (
    <div className="max-w-md space-y-2">
      <h3 className="text-sm font-semibold text-slate-800">参照元（今月）</h3>
      <BarsList
        label="参照元の訪問数"
        nameLabel="参照元"
        valueLabel="訪問数"
        limit={4}
        onItemClick={(item) => setPicked(`${item.name} を選択`)}
        data={[
          { name: "検索エンジン", value: 4820 },
          { name: "SNS", value: 2310 },
          { name: "直接アクセス", value: 1640 },
          { name: "メールマガジン", value: 920 },
          { name: "提携サイト", value: 410 },
          { name: "その他", value: 180 },
        ]}
      />
      <p className="text-xs text-slate-500">
        {picked || "行を押すと選択できます"}
      </p>
    </div>
  );
}
