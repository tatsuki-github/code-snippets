import { Aura, Backlight } from "./Backlight";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f97316"/><stop offset=".5" stop-color="#ec4899"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/><circle cx="230" cy="70" r="34" fill="#fde68a"/><path d="M0 160 L90 100 L160 150 L230 95 L320 150 V200 H0 Z" fill="#1e1b4b" opacity=".85"/></svg>`;
const sample = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export default function Demo() {
  return (
    <div className="flex max-w-2xl flex-wrap items-center gap-12 bg-slate-950 p-10">
      <Backlight blur={24}>
        <img
          src={sample}
          alt="夕焼けの山並み（サンプル画像）"
          width={240}
          height={150}
          className="block rounded-xl"
        />
      </Backlight>
      <Aura radius="9999px">
        <button
          type="button"
          className="rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white"
        >
          新機能を見る
        </button>
      </Aura>
    </div>
  );
}
