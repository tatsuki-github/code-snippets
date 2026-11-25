import { ReadMore } from "./ReadMore";

const review =
  "注文した翌日に届きました。梱包も丁寧で、説明書が日本語で分かりやすかったです。実際に一週間使ってみたところ、音が静かで夜間でも気になりません。フィルターの交換が少し手間ですが、全体としては満足しています。色は写真よりも少し明るめで、部屋の雰囲気に合っています。リピートする予定です。";

export default function Demo() {
  return (
    <div className="max-w-md space-y-6 text-sm leading-relaxed text-slate-700">
      <ReadMore lines={3}>
        <p>{review}</p>
      </ReadMore>
      <ReadMore maxHeight={60}>
        <p>{review}</p>
        <p className="mt-2">追記: 一か月後も問題なく動いています。</p>
      </ReadMore>
    </div>
  );
}
