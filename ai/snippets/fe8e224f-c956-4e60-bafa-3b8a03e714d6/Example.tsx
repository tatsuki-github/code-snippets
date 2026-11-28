import {
  BackgroundBeams,
  BackgroundLines,
  BeamsWithCollision,
} from "./BackgroundBeams";

export default function Demo() {
  return (
    <div className="grid max-w-4xl gap-4 sm:grid-cols-3">
      <BackgroundBeams className="h-56 rounded-xl bg-neutral-950">
        <div className="flex h-56 items-center justify-center text-lg font-bold text-white">
          流れる光の線
        </div>
      </BackgroundBeams>
      <BeamsWithCollision className="h-56 rounded-xl bg-gradient-to-b from-white to-slate-100">
        <div className="flex h-56 items-center justify-center text-lg font-bold text-slate-800">
          床で弾ける光
        </div>
      </BeamsWithCollision>
      <BackgroundLines className="h-56 rounded-xl bg-white">
        <div className="flex h-56 items-center justify-center text-lg font-bold text-slate-800">
          波打つ線
        </div>
      </BackgroundLines>
    </div>
  );
}
