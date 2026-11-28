import { useState } from "react";
import { ImageGenerationLoader, Loader, type LoaderVariant } from "./Loaders";

const variants: LoaderVariant[] = [
  "dots",
  "bars",
  "pulse",
  "orbit",
  "typing",
  "ring",
];

const art =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fb923c"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="480" height="320" fill="url(#s)"/><circle cx="330" cy="150" r="60" fill="#fde68a"/><path d="M0 250 L120 170 L220 240 L320 160 L480 260 V320 H0z" fill="#1e1b4b"/></svg>',
  );

export default function Demo() {
  const [run, setRun] = useState(0);
  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-wrap items-center gap-8 text-indigo-600">
        {variants.map((v) => (
          <div key={v} className="flex flex-col items-center gap-2">
            <Loader variant={v} label={`読み込み中（${v}）`} />
            <span className="text-xs text-slate-500">{v}</span>
          </div>
        ))}
      </div>
      <div className="max-w-sm space-y-2">
        <ImageGenerationLoader
          key={run}
          src={art}
          alt="夕焼けの山の絵"
          duration={4000}
          className="aspect-[3/2]"
        />
        <button
          type="button"
          onClick={() => setRun((r) => r + 1)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
        >
          もう一度生成する
        </button>
      </div>
    </div>
  );
}
