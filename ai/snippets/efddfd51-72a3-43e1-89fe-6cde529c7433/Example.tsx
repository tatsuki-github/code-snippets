import {
  DotPattern,
  GridPattern,
  HexagonPattern,
  ScalesPattern,
  StripedPattern,
} from "./BackgroundPattern";

export default function Demo() {
  return (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <div className="relative h-40 rounded-xl border border-slate-200 bg-white">
        <DotPattern mask="radial" />
        <p className="relative p-4 text-sm font-semibold text-slate-700">
          ドット（中央だけ表示）
        </p>
      </div>
      <GridPattern
        mask="bottom"
        squares={[
          [1, 1],
          [3, 2],
          [5, 0],
        ]}
        squareColor="rgb(99 102 241 / 0.25)"
        className="h-40 rounded-xl border border-slate-200 bg-white"
      >
        <p className="p-4 text-sm font-semibold text-slate-700">
          方眼（強調する升目つき）
        </p>
      </GridPattern>
      <div className="relative h-40 rounded-xl border border-slate-200 bg-white">
        <StripedPattern direction="left" color="rgb(244 114 182 / 0.4)" />
        <p className="relative p-4 text-sm font-semibold text-slate-700">
          斜線
        </p>
      </div>
      <div className="relative h-40 rounded-xl border border-slate-200 bg-slate-900">
        <HexagonPattern color="rgb(56 189 248 / 0.35)" mask="y" />
        <p className="relative p-4 text-sm font-semibold text-white">
          六角形（上下をフェード）
        </p>
      </div>
      <ScalesPattern
        direction="diagonal"
        className="h-32 rounded-xl border border-slate-200 bg-white sm:col-span-2"
      >
        <p className="p-4 text-sm font-semibold text-slate-700">
          細線の面（Scales）
        </p>
      </ScalesPattern>
    </div>
  );
}
