import { FloatingParticles3D, Particles, Sparkles } from "./Particles";

export default function Demo() {
  return (
    <div className="grid max-w-4xl gap-4 sm:grid-cols-3">
      <Particles
        className="h-48 rounded-xl border border-slate-200 bg-white"
        color="rgb(71 85 105)"
        density={10}
      >
        <div className="flex h-48 items-center justify-center text-lg font-bold text-slate-800">
          漂う粒子
        </div>
      </Particles>
      <Sparkles className="h-48 rounded-xl bg-black" color="rgb(253 224 71)">
        <div className="flex h-48 items-center justify-center text-lg font-bold text-white">
          きらめく粒
        </div>
      </Sparkles>
      <FloatingParticles3D className="h-48 rounded-xl bg-slate-950">
        <div className="flex h-48 items-end p-4 text-lg font-bold text-white">
          回転する 3D の粒
        </div>
      </FloatingParticles3D>
    </div>
  );
}
