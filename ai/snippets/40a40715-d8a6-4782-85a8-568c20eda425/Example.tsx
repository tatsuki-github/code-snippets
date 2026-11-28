import { AsciiArt } from "./AsciiArt";

/** canvas に描くサンプル画像（明るい背景に、影の付いた球） */
const paintSphere = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(
    w * 0.42,
    h * 0.38,
    h * 0.04,
    w * 0.5,
    h * 0.5,
    h * 0.42,
  );
  g.addColorStop(0, "#f8fafc");
  g.addColorStop(0.6, "#64748b");
  g.addColorStop(1, "#0f172a");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * 0.4, 0, Math.PI * 2);
  ctx.fill();
};

export default function Demo() {
  return (
    <div className="flex max-w-3xl flex-wrap gap-6">
      <AsciiArt
        src={paintSphere}
        alt="球体の ASCII アート"
        columns={64}
        width={320}
        height={200}
        className="rounded-lg border border-slate-200 bg-white p-2"
      />
      <AsciiArt
        src={paintSphere}
        alt="球体の ASCII アート（ブロック文字）"
        columns={40}
        charset="blocks"
        fontSize={9}
        color="#047857"
        background="#ecfdf5"
        className="rounded-lg p-2"
      />
    </div>
  );
}
