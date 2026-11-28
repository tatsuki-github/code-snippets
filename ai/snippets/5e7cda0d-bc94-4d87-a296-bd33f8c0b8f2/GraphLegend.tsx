/**
 * GraphLegend — グラフの凡例兼フィルター（種類ごとの色・形・件数。押すと表示・非表示を切り替える）
 *
 * 設計参考: Neo4j Bloom の凡例, Kibana Graph, Material UI Chip（フィルター）
 * - 各項目はトグルボタン（aria-pressed = 表示中）。隠した項目は色を抜いて取り消し線
 * - 「これだけ」で 1 種類だけ表示、「すべて表示」で元に戻す。すべて隠すこともできる（空の表示は利用側で案内する）
 * - countByType でノードの種類ごとの件数を数えられる。並び順は items の順
 * - 形は KnowledgeGraph と同じ circle / square / diamond / hexagon / triangle
 */

import { useId } from "react";

export type LegendShape = "circle" | "square" | "diamond" | "hexagon" | "triangle";

export interface LegendItem {
  type: string;
  label?: string;
  color: string;
  shape?: LegendShape;
  count?: number;
}

/** type ごとの件数（type なしは ""） */
export function countByType(nodes: { type?: string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const n of nodes) out[n.type ?? ""] = (out[n.type ?? ""] ?? 0) + 1;
  return out;
}

/** type を 1 つ隠す・戻す */
export function toggleHidden(hidden: string[], type: string): string[] {
  return hidden.includes(type) ? hidden.filter((t) => t !== type) : [...hidden, type];
}

/** type だけを表示する（すでにそれだけなら全部戻す） */
export function soloHidden(items: LegendItem[], hidden: string[], type: string): string[] {
  const others = items.map((i) => i.type).filter((t) => t !== type);
  const alreadySolo = !hidden.includes(type) && others.every((t) => hidden.includes(t));
  return alreadySolo ? [] : others;
}

function Swatch({ shape = "circle", color, muted }: { shape?: LegendShape; color: string; muted: boolean }) {
  const r = 5;
  const d =
    shape === "square"
      ? "M-4.4,-4.4H4.4V4.4H-4.4Z"
      : shape === "diamond"
        ? "M0,-6L6,0L0,6L-6,0Z"
        : shape === "hexagon"
          ? "M0,-5.25L4.55,-2.63L4.55,2.63L0,5.25L-4.55,2.63L-4.55,-2.63Z"
          : shape === "triangle"
            ? "M0,-5.5L5.63,4.25L-5.63,4.25Z"
            : `M${-r},0a${r},${r} 0 1,0 ${r * 2},0a${r},${r} 0 1,0 ${-r * 2},0`;
  return (
    <svg aria-hidden width={14} height={14} viewBox="-7 -7 14 14" className="shrink-0">
      <path d={d} fill={muted ? "none" : color} stroke={color} strokeWidth={1.5} />
    </svg>
  );
}

interface GraphLegendProps {
  items: LegendItem[];
  hidden: string[];
  onChange: (hidden: string[]) => void;
  title?: string;
  /** 「これだけ」ボタンを出す（既定 true） */
  solo?: boolean;
  orientation?: "horizontal" | "vertical";
  className?: string;
}

export function GraphLegend({ items, hidden, onChange, title = "種類", solo = true, orientation = "horizontal", className = "" }: GraphLegendProps) {
  const id = useId();
  const shownCount = items.filter((i) => !hidden.includes(i.type)).length;
  return (
    <div role="group" aria-labelledby={`${id}-title`} className={["text-sm", className].join(" ")}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span id={`${id}-title`} className="text-xs font-semibold text-slate-600">
          {title}
          <span className="ml-1 font-normal text-slate-400">
            {shownCount}/{items.length}
          </span>
        </span>
        {hidden.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="rounded px-1.5 text-xs text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
            すべて表示
          </button>
        )}
      </div>
      <ul className={orientation === "vertical" ? "flex flex-col gap-1" : "flex flex-wrap gap-1.5"}>
        {items.map((item) => {
          const off = hidden.includes(item.type);
          const label = item.label ?? (item.type || "その他");
          return (
            <li key={item.type} className="group flex items-center">
              <button
                type="button"
                aria-pressed={!off}
                onClick={() => onChange(toggleHidden(hidden, item.type))}
                className={[
                  "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                  off ? "border-dashed border-slate-300 bg-white text-slate-400" : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50",
                  orientation === "vertical" ? "w-full" : "",
                ].join(" ")}
              >
                <Swatch shape={item.shape} color={item.color} muted={off} />
                <span className={off ? "line-through" : ""}>{label}</span>
                {item.count !== undefined && <span className="tabular-nums text-slate-400">{item.count.toLocaleString("ja-JP")}</span>}
              </button>
              {solo && items.length > 1 && (
                <button
                  type="button"
                  aria-label={`${label}だけ表示`}
                  onClick={() => onChange(soloHidden(items, hidden, item.type))}
                  className="ml-0.5 rounded px-1 text-[11px] text-slate-400 hover:text-slate-700 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:opacity-0 sm:group-hover:opacity-100"
                >
                  これだけ
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
