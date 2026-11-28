import { useState } from "react";
import { OverflowList } from "./OverflowList";

const tags = [
  "React",
  "TypeScript",
  "Next.js",
  "Tailwind CSS",
  "Node.js",
  "Python",
  "Azure",
  "Cloudflare Workers",
  "Supabase",
  "PostgreSQL",
  "Docker",
  "GitHub Actions",
];

export default function Demo() {
  const [width, setWidth] = useState(360);
  return (
    <div className="flex flex-col gap-3">
      <label className="flex items-center gap-2 text-sm text-slate-600">
        幅
        <input
          type="range"
          min={160}
          max={640}
          value={width}
          onChange={(e) => setWidth(Number(e.target.value))}
          aria-valuetext={`${width}px`}
        />
        <span className="tabular-nums">{width}px</span>
      </label>
      <div
        className="rounded-lg border border-dashed border-slate-300 p-2"
        style={{ width }}
      >
        <OverflowList
          items={tags}
          getKey={(t) => t}
          renderItem={(t) => (
            <span className="inline-flex h-7 items-center rounded-full bg-blue-50 px-2.5 text-xs font-medium text-blue-700">
              {t}
            </span>
          )}
          renderHiddenItem={(t) => (
            <span className="block rounded px-2 py-1 text-sm text-slate-700 hover:bg-slate-50">
              {t}
            </span>
          )}
        />
      </div>
      <p className="text-xs text-slate-500">
        幅を変えると収まる数が変わり、残りは「+N」にまとまります（押すと一覧）
      </p>
    </div>
  );
}
