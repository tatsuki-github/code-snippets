import { DitherField, DitherImage } from "./DitherImage";

/** canvas に描くサンプル画像（横に明るくなるグラデーションと円） */
const paintScene = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#0f172a");
  g.addColorStop(1, "#e2e8f0");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const r = ctx.createRadialGradient(
    w * 0.3,
    h * 0.4,
    4,
    w * 0.3,
    h * 0.4,
    h * 0.45,
  );
  r.addColorStop(0, "#ffffff");
  r.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = r;
  ctx.fillRect(0, 0, w, h);
};

export default function Demo() {
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap gap-4">
        <DitherImage
          src={paintScene}
          alt="ディザで 2 色化したグラデーション（4×4 行列）"
          width={240}
          height={150}
          pixelSize={2}
          className="overflow-hidden rounded-lg"
        />
        <DitherImage
          src={paintScene}
          alt="ディザで 2 色化したグラデーション（8×8 行列・色指定）"
          width={240}
          height={150}
          pixelSize={3}
          matrixSize={8}
          darkColor="#7c2d12"
          lightColor="#fed7aa"
          className="overflow-hidden rounded-lg"
        />
      </div>
      <DitherField
        className="flex h-40 items-center justify-center rounded-xl"
        color="#22d3ee"
      >
        <p className="rounded bg-slate-950/70 px-4 py-2 text-lg font-bold text-white">
          ディザの波を背景に
        </p>
      </DitherField>
    </div>
  );
}
