import { HoverEffectCards } from "./HoverEffectCards";

const items = [
  {
    title: "請求書の自動作成",
    description: "取引先と金額を選ぶだけで、毎月の請求書を作ります。",
    href: "#invoice",
  },
  {
    title: "経費の読み取り",
    description: "領収書の写真から日付と金額を読み取ります。",
    href: "#expense",
  },
  {
    title: "勤怠の集計",
    description: "打刻から残業時間を自動で集計します。",
    href: "#attendance",
  },
  {
    title: "承認フロー",
    description: "金額に応じて承認者を切り替えられます。",
    href: "#approval",
  },
  {
    title: "レポート",
    description: "部門別の売上と経費をグラフで確認できます。",
    href: "#report",
  },
  {
    title: "外部連携",
    description: "会計ソフトや銀行口座のデータを取り込みます。",
    href: "#integration",
  },
];

export default function Demo() {
  return (
    <div className="mx-auto max-w-5xl p-4">
      <HoverEffectCards items={items} aria-label="主な機能" />
    </div>
  );
}
