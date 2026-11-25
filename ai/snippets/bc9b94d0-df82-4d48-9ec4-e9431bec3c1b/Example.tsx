import { Marquee } from "./Marquee";

const logos = ["A 商事", "B 製作所", "C 物流", "D 銀行", "E 電機", "F 食品", "G 不動産"];

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-4">
      <Marquee aria-label="導入企業" className="rounded-lg border border-slate-200 bg-white py-4">
        {logos.map((l) => (
          <span key={l} className="whitespace-nowrap rounded bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600">
            {l}
          </span>
        ))}
      </Marquee>
      <Marquee aria-label="お知らせ" direction="right" speed={60} pauseButton className="bg-amber-50 py-2 text-sm text-amber-900">
        <span className="whitespace-nowrap">【重要】11/30 2:00〜4:00 はメンテナンスのため停止します</span>
        <span className="whitespace-nowrap">年末年始の営業日のご案内</span>
      </Marquee>
    </div>
  );
}
