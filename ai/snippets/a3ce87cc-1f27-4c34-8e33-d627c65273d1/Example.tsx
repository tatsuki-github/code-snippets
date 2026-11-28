import { MASK_SHAPES, Mask } from "./Mask";

// 外部画像の代わりに、風景風の SVG を data URI で用意する
const photo = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#fde68a"/></linearGradient></defs><rect width="120" height="120" fill="url(#s)"/><circle cx="88" cy="34" r="14" fill="#fb923c"/><path d="M0 92l34-34 26 24 22-18 38 30v26H0z" fill="#15803d"/></svg>',
)}`;

const labels: Record<string, string> = {
  squircle: "スクワークル",
  circle: "円",
  hexagon: "六角形",
  "hexagon-2": "六角形（横）",
  heart: "ハート",
  star: "星",
  "star-2": "星（太）",
  triangle: "三角形",
  "triangle-down": "逆三角形",
  diamond: "ひし形",
  pentagon: "五角形",
  decagon: "十角形",
  parallelogram: "平行四辺形",
};

export default function Demo() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-4">
        {MASK_SHAPES.map((shape) => (
          <figure key={shape} className="flex flex-col items-center gap-1">
            <Mask shape={shape} size={72}>
              <img src={photo} alt="" className="size-full object-cover" />
            </Mask>
            <figcaption className="text-xs text-slate-500">
              {labels[shape]}
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Mask shape="squircle" size={56}>
          <div className="flex size-full items-center justify-center bg-gradient-to-br from-violet-500 to-fuchsia-500 text-lg font-bold text-white">
            山
          </div>
        </Mask>
        <div>
          <p className="text-sm font-semibold text-slate-800">山田 太郎</p>
          <p className="text-xs text-slate-500">
            要素（div）も同じように切り抜けます
          </p>
        </div>
      </div>
    </div>
  );
}
