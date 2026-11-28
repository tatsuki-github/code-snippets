import { FunnelChart } from "./FunnelChart";

export default function Demo() {
  return (
    <div className="max-w-2xl">
      <FunnelChart
        title="申し込みまでの流れ（11 月）"
        formatValue={(v) => `${v.toLocaleString("ja-JP")} 人`}
        stages={[
          { label: "サイト訪問", value: 12000 },
          { label: "料金ページ", value: 4800 },
          { label: "無料登録", value: 1500 },
          { label: "有料申し込み", value: 360 },
        ]}
      />
    </div>
  );
}
