import { DraggableCard, DraggableCardContainer } from "./DraggableCard";

const places = [
  { title: "海辺の町", color: "from-sky-300 to-cyan-500" },
  { title: "山の温泉", color: "from-emerald-300 to-teal-600" },
  { title: "古い商店街", color: "from-amber-200 to-orange-500" },
  { title: "夜の港", color: "from-indigo-400 to-slate-800" },
];

export default function Demo() {
  return (
    <DraggableCardContainer className="rounded-xl bg-slate-100">
      {places.map((p) => (
        <DraggableCard key={p.title} label={p.title} className="w-44">
          <div className={`h-32 rounded-lg bg-gradient-to-br ${p.color}`} />
          <p className="mt-2 text-center text-sm font-semibold text-slate-800">
            {p.title}
          </p>
        </DraggableCard>
      ))}
    </DraggableCardContainer>
  );
}
