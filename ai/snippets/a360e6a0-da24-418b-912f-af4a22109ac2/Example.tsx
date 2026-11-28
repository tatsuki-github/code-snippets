import { DottedGlowBackground, FlickeringGrid } from "./FlickeringGrid";

export default function Demo() {
  return (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <FlickeringGrid
        className="h-48 rounded-xl border border-slate-200 bg-white"
        color="rgb(79 70 229)"
        maxOpacity={0.4}
      >
        <div className="flex h-48 items-center justify-center text-lg font-bold text-slate-800">
          明滅する升目
        </div>
      </FlickeringGrid>
      <DottedGlowBackground
        className="h-48 rounded-xl bg-slate-950"
        glowColor="rgb(250 204 21)"
      >
        <div className="flex h-48 items-center justify-center text-lg font-bold text-white">
          ゆっくり光る点
        </div>
      </DottedGlowBackground>
    </div>
  );
}
