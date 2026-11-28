import {
  HeroHighlight,
  Highlight,
  Highlighter,
  PointerHighlight,
  SquigglyText,
} from "./Highlighter";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-6 rounded-lg bg-white p-6 text-lg leading-loose text-slate-800">
      <p>
        今週は <Highlighter>締め切り</Highlighter> が 2 件あります。
        <Highlighter action="underline" color="#ef4444">
          金曜の午後
        </Highlighter>{" "}
        までに提出し、
        <Highlighter action="circle" color="#3b82f6">
          レビュー
        </Highlighter>{" "}
        を受けてください。
        <Highlighter action="strike-through" color="#64748b">
          月曜の定例
        </Highlighter>{" "}
        は中止です。
        <Highlighter action="box" color="#16a34a">
          確認済み
        </Highlighter>{" "}
        の項目は
        <Highlighter action="bracket" color="#a855f7">
          一覧
        </Highlighter>{" "}
        に残ります。
      </p>
      <p className="text-2xl font-bold">
        大切なのは <PointerHighlight>続けること</PointerHighlight> です
      </p>
      <p className="text-xl">
        説明文の中で <SquigglyText>ここだけ</SquigglyText> を目立たせます
      </p>
      <HeroHighlight className="h-48 rounded-lg border border-slate-200">
        <p className="px-4 text-center text-2xl font-bold text-slate-900">
          毎日の作業を、
          <Highlight className="text-slate-900">もっと楽に</Highlight>
        </p>
      </HeroHighlight>
    </div>
  );
}
