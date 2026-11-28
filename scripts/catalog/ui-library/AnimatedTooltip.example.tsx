import { AnimatedTooltip, TooltipCard } from "./AnimatedTooltip";

const face = (initial: string, from: string, to: string) => (
  <span
    className="flex h-full w-full items-center justify-center text-sm font-bold text-white"
    style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
  >
    {initial}
  </span>
);

const people = [
  {
    id: "1",
    name: "山田 太郎",
    role: "デザイナー",
    avatar: face("山", "#0ea5e9", "#6366f1"),
  },
  {
    id: "2",
    name: "佐藤 花子",
    role: "エンジニア",
    avatar: face("佐", "#10b981", "#0ea5e9"),
  },
  {
    id: "3",
    name: "鈴木 一郎",
    role: "プロダクト",
    avatar: face("鈴", "#f59e0b", "#ef4444"),
  },
  {
    id: "4",
    name: "田中 次郎",
    role: "営業",
    avatar: face("田", "#a855f7", "#ec4899"),
  },
];

export default function Demo() {
  return (
    <div className="space-y-10 p-10">
      <AnimatedTooltip aria-label="プロジェクトメンバー" people={people} />
      <p className="max-w-md text-sm leading-relaxed text-slate-600">
        このプロジェクトでは{" "}
        <TooltipCard
          content={
            <>
              <span className="block font-semibold text-slate-900">
                デザインシステム
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                色・文字・部品のルールをまとめたもの。画面の一貫性を保つために使います。
              </span>
            </>
          }
        >
          デザインシステム
        </TooltipCard>{" "}
        を使って画面を作っています。
      </p>
    </div>
  );
}
