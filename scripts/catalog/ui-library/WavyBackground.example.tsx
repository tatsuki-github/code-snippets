import { Vortex, WavyBackground } from "./WavyBackground";

export default function Demo() {
  return (
    <div className="grid max-w-4xl gap-4 sm:grid-cols-2">
      <WavyBackground className="h-56 rounded-xl bg-slate-950">
        <div className="flex h-56 flex-col items-center justify-center gap-1 text-white">
          <p className="text-2xl font-bold">波の背景</p>
          <p className="text-sm text-slate-300">色の帯がゆらゆら重なります</p>
        </div>
      </WavyBackground>
      <Vortex className="h-56 rounded-xl bg-black" particleCount={240}>
        <div className="flex h-56 items-center justify-center text-2xl font-bold text-white">
          渦巻く粒子
        </div>
      </Vortex>
    </div>
  );
}
