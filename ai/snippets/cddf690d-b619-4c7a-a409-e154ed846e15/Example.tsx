import { RetroGrid } from "./RetroGrid";

export default function Demo() {
  return (
    <RetroGrid
      className="h-64 max-w-2xl rounded-xl bg-gradient-to-b from-indigo-950 to-fuchsia-900"
      lineColor="rgb(244 114 182 / 0.8)"
    >
      <div className="flex h-64 items-center justify-center">
        <h3 className="text-3xl font-black tracking-widest text-white">
          RETRO NIGHT
        </h3>
      </div>
    </RetroGrid>
  );
}
