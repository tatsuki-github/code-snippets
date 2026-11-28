import { SkipNavContent, SkipNavLink } from "./SkipNav";

export default function Demo() {
  return (
    <div className="relative max-w-lg overflow-hidden rounded-lg border border-slate-200 text-sm text-slate-700">
      <SkipNavLink contentId="skip-demo-main" className="focus:absolute" />
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <span className="font-semibold">サンプル株式会社</span>
        {["製品", "導入事例", "料金", "ブログ", "採用"].map((label) => (
          <a
            key={label}
            href="#skip-demo-main"
            className="text-slate-600 hover:underline"
          >
            {label}
          </a>
        ))}
      </header>
      <SkipNavContent
        id="skip-demo-main"
        as="section"
        aria-label="本文"
        className="space-y-2 p-4 focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <h3 className="font-semibold">本文</h3>
        <p>
          この枠を Tab
          で操作すると、最初に「本文へスキップ」が現れ、押すとメニューを飛ばしてここへ移ります。
        </p>
      </SkipNavContent>
    </div>
  );
}
