import {
  BackgroundBoxes,
  BackgroundRippleEffect,
  CubesGrid,
  InteractiveGridPattern,
} from "./InteractiveGrid";

export default function Demo() {
  return (
    <div className="grid max-w-4xl gap-4 sm:grid-cols-2">
      <InteractiveGridPattern className="h-56 rounded-xl border border-slate-200 bg-white">
        <div className="flex h-56 items-center justify-center text-lg font-bold text-slate-800">
          升目の上でカーソルを動かす
        </div>
      </InteractiveGridPattern>
      <BackgroundBoxes className="h-56 rounded-xl bg-slate-900">
        <div className="flex h-56 flex-col items-center justify-center gap-3 text-white">
          <p className="text-lg font-bold">斜めの箱がホバーで色付く</p>
          <button
            type="button"
            className="rounded-md bg-white px-3 py-1 text-sm font-semibold text-slate-900"
          >
            はじめる
          </button>
        </div>
      </BackgroundBoxes>
      <BackgroundRippleEffect
        className="h-56 rounded-xl border border-slate-200 bg-slate-50"
        cellSize={44}
      >
        <div className="flex h-56 items-center justify-center text-lg font-bold text-slate-800">
          升目をクリックすると波紋
        </div>
      </BackgroundRippleEffect>
      <CubesGrid className="h-56 rounded-xl bg-slate-950" rows={8} cols={8}>
        <div className="pointer-events-none flex h-56 items-end p-4 text-lg font-bold text-white">
          カーソル周りの立方体が浮く
        </div>
      </CubesGrid>
    </div>
  );
}
