import { Accordion } from "./Accordion";

const ITEMS = [
  { value: "a", title: "返品はできますか？", content: "商品到着後 30 日以内であれば返品できます。" },
  { value: "b", title: "支払い方法は？", content: "クレジットカード、銀行振込、コンビニ払いに対応しています。" },
  { value: "c", title: "海外発送（準備中）", content: "", disabled: true },
];

export default function Demo() {
  return (
    <div className="max-w-lg space-y-6">
      <Accordion items={ITEMS} defaultOpen={["a"]} />
      <Accordion items={ITEMS.slice(0, 2)} multiple defaultOpen={["a", "b"]} />
    </div>
  );
}
