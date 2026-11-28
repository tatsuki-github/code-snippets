import { Orbit, OrbitingCircles } from "./OrbitingCircles";

const Badge = ({ text, color }: { text: string; color: string }) => (
  <span
    className={[
      "flex h-full w-full items-center justify-center rounded-full text-xs font-bold text-white shadow",
      color,
    ].join(" ")}
  >
    {text}
  </span>
);

export default function Demo() {
  return (
    <OrbitingCircles
      aria-label="連携できるサービス: メール、カレンダー、チャット、ストレージ、表計算、タスク"
      center={
        <span className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-lg">
          Sample
        </span>
      }
    >
      <Orbit radius={70} duration={18} iconSize={32}>
        <Badge text="メ" color="bg-sky-500" />
        <Badge text="カ" color="bg-emerald-500" />
        <Badge text="チ" color="bg-violet-500" />
      </Orbit>
      <Orbit radius={130} duration={30} reverse iconSize={40} startAngle={30}>
        <Badge text="保" color="bg-amber-500" />
        <Badge text="表" color="bg-rose-500" />
        <Badge text="タ" color="bg-indigo-500" />
      </Orbit>
    </OrbitingCircles>
  );
}
