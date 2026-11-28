import { PixelatedCanvas, PixelImage, WebcamPixelGrid } from "./PixelImage";

/** canvas に描くサンプル画像（同一オリジンなので getImageData で読める） */
const paintSunset = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#1e3a8a");
  sky.addColorStop(0.55, "#f472b6");
  sky.addColorStop(1, "#fbbf24");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fde68a";
  ctx.beginPath();
  ctx.arc(w * 0.68, h * 0.55, h * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#312e81";
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.75);
  ctx.lineTo(w * 0.3, h * 0.55);
  ctx.lineTo(w * 0.55, h * 0.78);
  ctx.lineTo(w * 0.8, h * 0.6);
  ctx.lineTo(w, h * 0.72);
  ctx.lineTo(w, h);
  ctx.fill();
};

export default function Demo() {
  return (
    <div className="flex max-w-3xl flex-wrap items-start gap-6">
      <figure className="space-y-1">
        <PixelImage
          src={paintSunset}
          alt="夕焼けの山（サンプル）"
          width={280}
          height={180}
          grayscale
          className="rounded-lg"
        />
        <figcaption className="text-xs text-slate-500">
          粗いモザイクから鮮明に
        </figcaption>
      </figure>
      <figure className="space-y-1">
        <PixelatedCanvas
          src={paintSunset}
          alt="ドットで描いた夕焼けの山（サンプル）"
          width={280}
          height={180}
          cellSize={7}
          shape="circle"
          className="overflow-hidden rounded-lg"
        />
        <figcaption className="text-xs text-slate-500">
          カーソルでドットが歪む
        </figcaption>
      </figure>
      <WebcamPixelGrid cols={40} rows={30} cellSize={7} />
    </div>
  );
}
