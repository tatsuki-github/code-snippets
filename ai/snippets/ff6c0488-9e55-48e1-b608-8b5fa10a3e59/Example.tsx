import { Lens } from "./Lens";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bae6fd"/><stop offset="1" stop-color="#e0f2fe"/></linearGradient></defs><rect width="480" height="300" fill="url(#s)"/><path d="M0 220 L120 120 L200 190 L300 90 L480 230 V300 H0 Z" fill="#0f766e"/><path d="M270 120 L300 90 L330 118 Z" fill="#fff"/><g fill="#065f46">${Array.from({ length: 14 }, (_, i) => `<path d="M${20 + i * 33} 290 l10 -30 l10 30 Z"/>`).join("")}</g><text x="24" y="40" font-family="sans-serif" font-size="14" fill="#0c4a6e">サンプル山 標高 1,234 m</text></svg>`;
const sample = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export default function Demo() {
  return (
    <div className="max-w-xl space-y-2">
      <Lens
        zoom={2.5}
        size={140}
        className="rounded-xl"
        aria-label="山の写真を拡大"
      >
        <img
          src={sample}
          alt="山と森のイラスト（サンプル）"
          width={480}
          height={300}
          className="block h-auto w-full"
        />
      </Lens>
      <p className="text-xs text-slate-500">
        カーソルを重ねるか、画像にフォーカスして矢印キーで動かします（+ / -
        で倍率）。
      </p>
    </div>
  );
}
