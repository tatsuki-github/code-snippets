import { DescriptionList } from "./DescriptionList";

export default function Demo() {
  return (
    <div className="max-w-3xl space-y-8">
      <DescriptionList
        title="取引先情報"
        extra={<button className="text-sm text-blue-700 hover:underline">編集</button>}
        items={[
          { label: "会社名", value: "株式会社サンプル商事" },
          { label: "取引先コード", value: <span className="font-mono">C-000123</span>, copyText: "C-000123" },
          { label: "担当者", value: "山田 太郎" },
          { label: "電話番号", value: "03-1234-5678" },
          { label: "住所", value: "東京都千代田区丸の内 1-1-1 サンプルビル 10F", span: 2 },
          { label: "備考", value: null, span: 2 },
        ]}
      />
      <DescriptionList
        bordered
        layout="vertical"
        columns={3}
        items={[
          { label: "注文番号", value: "#20261125-001" },
          { label: "注文日", value: "2026年11月25日" },
          { label: "ステータス", value: <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">発送済み</span> },
        ]}
      />
    </div>
  );
}
