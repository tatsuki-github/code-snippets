import { CanvasRevealEffect } from "./CanvasRevealEffect";

const plans = [
  {
    name: "スタンダード",
    price: "月額 980 円",
    colors: ["#22d3ee", "#38bdf8"],
  },
  {
    name: "プロ",
    price: "月額 2,480 円",
    colors: ["#a78bfa", "#f472b6", "#fb7185"],
  },
];

export default function Demo() {
  return (
    <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
      {plans.map((p) => (
        <CanvasRevealEffect key={p.name} colors={p.colors} className="h-56">
          <a
            href="#plan"
            className="flex h-full flex-col items-center justify-center gap-2 rounded-2xl text-white outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <span className="text-lg font-bold">{p.name}</span>
            <span className="text-sm text-slate-300">{p.price}</span>
            <span className="text-xs text-slate-400">
              カーソルを重ねてください
            </span>
          </a>
        </CanvasRevealEffect>
      ))}
    </div>
  );
}
