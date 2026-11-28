import { useRef } from "react";
import { FloatingNavbar, NavbarMenu, ResizableNavbar } from "./FloatingNavbar";

const links = [
  { label: "ホーム", href: "#home" },
  { label: "料金", href: "#pricing" },
  { label: "導入事例", href: "#cases" },
  { label: "お問い合わせ", href: "#contact" },
];

const filler = Array.from(
  { length: 12 },
  (_, i) =>
    `セクション ${i + 1} の本文です。下へスクロールするとバーが隠れ、上へ戻すと現れます。`,
);

export default function Demo() {
  const boxA = useRef<HTMLDivElement>(null);
  const boxB = useRef<HTMLDivElement>(null);
  return (
    <div className="space-y-6">
      <NavbarMenu
        aria-label="製品メニュー"
        menus={[
          {
            label: "製品",
            items: [
              {
                label: "分析",
                href: "#a",
                description: "ダッシュボードとレポート",
              },
              {
                label: "自動化",
                href: "#b",
                description: "ワークフローの自動実行",
              },
            ],
          },
          {
            label: "リソース",
            items: [
              { label: "ドキュメント", href: "#docs" },
              { label: "ブログ", href: "#blog" },
            ],
          },
          {
            label: "会社",
            items: [{ label: "サンプル株式会社について", href: "#about" }],
          },
        ]}
      />
      <div
        ref={boxA}
        className="relative h-64 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50"
      >
        <FloatingNavbar
          items={links}
          currentHref="#home"
          position="sticky"
          scrollContainer={boxA}
          action={
            <button className="rounded-full bg-slate-900 px-3 py-1.5 text-sm text-white">
              ログイン
            </button>
          }
        />
        <div className="space-y-6 p-6 pt-10">
          {filler.map((t) => (
            <p key={t} className="text-sm text-slate-600">
              {t}
            </p>
          ))}
        </div>
      </div>
      <div
        ref={boxB}
        className="relative h-64 overflow-y-auto rounded-xl border border-slate-200 bg-gradient-to-b from-indigo-50 to-white"
      >
        <ResizableNavbar
          logo={<span className="font-bold text-indigo-700">Sample</span>}
          items={links}
          currentHref="#pricing"
          position="sticky"
          threshold={40}
          scrollContainer={boxB}
          action={
            <button className="rounded-full bg-indigo-600 px-3 py-1.5 text-sm text-white">
              無料で試す
            </button>
          }
        />
        <div className="space-y-6 p-6">
          {filler.map((t) => (
            <p key={t} className="text-sm text-slate-600">
              {t}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
