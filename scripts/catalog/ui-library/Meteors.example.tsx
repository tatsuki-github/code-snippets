import { Meteors, ShootingStars, StarsBackground } from "./Meteors";

export default function Demo() {
  return (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <Meteors className="h-56 rounded-xl bg-slate-900" count={16}>
        <div className="flex h-56 flex-col justify-end p-5 text-white">
          <p className="text-lg font-bold">流星が降る背景</p>
          <p className="text-sm text-slate-300">カードの装飾に</p>
        </div>
      </Meteors>
      <div className="relative h-56 overflow-hidden rounded-xl bg-neutral-950">
        <StarsBackground />
        <ShootingStars />
        <p className="relative flex h-56 items-center justify-center text-lg font-bold text-white">
          星空と流れ星
        </p>
      </div>
    </div>
  );
}
