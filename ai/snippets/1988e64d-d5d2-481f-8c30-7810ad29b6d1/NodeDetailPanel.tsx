/**
 * NodeDetailPanel — グラフで選んだノードの詳細（種類・説明・属性・関係・出典）。関係先を押すとそのノードへ移る
 *
 * 設計参考: Neo4j Bloom のノード詳細, Obsidian のバックリンク, Wikidata のステートメント表示
 * - 関係は「関係名 × 向き（出る / 入る）」でまとめ、件数の多い順。各グループは maxPerGroup 件まで出し、残りは「さらに n 件」
 * - 属性は値が空のものを省く。配列は「、」でつなぐ。真偽値は「はい / いいえ」
 * - 出典（Graph RAG の根拠になった文書など）は http / https のリンクだけを開けるようにする（javascript: などは文字だけ表示）
 * - node が null のときは案内を出す。onClose を渡すと閉じるボタンを出す
 */

import { useId, useState } from "react";

export interface DetailNode {
  id: string;
  label: string;
  type?: string;
  description?: string;
  properties?: Record<string, string | number | boolean | null | undefined | string[]>;
  sources?: { title: string; url?: string; excerpt?: string }[];
}

export interface DetailEdge {
  source: string;
  target: string;
  label?: string;
}

export interface RelationGroup {
  label: string;
  direction: "out" | "in";
  items: { id: string; label: string; type?: string }[];
}

/** ノードの関係を「関係名 × 向き」でまとめる（件数の多い順、同数なら関係名順。自己ループは出る向きに 1 回） */
export function groupRelations(id: string, nodes: { id: string; label: string; type?: string }[], edges: DetailEdge[]): RelationGroup[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const groups = new Map<string, RelationGroup>();
  const push = (label: string, direction: "out" | "in", otherId: string) => {
    const key = `${direction}\u0000${label}`;
    const g = groups.get(key) ?? { label, direction, items: [] };
    if (!g.items.some((x) => x.id === otherId)) {
      const other = byId.get(otherId);
      g.items.push({ id: otherId, label: other?.label ?? otherId, type: other?.type });
    }
    groups.set(key, g);
  };
  for (const e of edges) {
    const label = e.label ?? "関連";
    if (e.source === id) push(label, "out", e.target);
    else if (e.target === id) push(label, "in", e.source);
  }
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label, "ja") || (a.direction === "out" ? -1 : 1));
}

/** 表示用の属性値（空は null） */
export function formatProperty(value: string | number | boolean | null | undefined | string[]): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.length ? value.join("、") : null;
  if (typeof value === "boolean") return value ? "はい" : "いいえ";
  if (typeof value === "number") return Number.isFinite(value) ? value.toLocaleString("ja-JP") : null;
  return value.trim() === "" ? null : value;
}

/** http / https だけを安全なリンクとして返す */
export function safeHref(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

interface NodeDetailPanelProps {
  node: DetailNode | null;
  nodes: { id: string; label: string; type?: string }[];
  edges: DetailEdge[];
  onNavigate?: (id: string) => void;
  onClose?: () => void;
  typeLabel?: (type: string) => string;
  typeColor?: (type: string) => string;
  maxPerGroup?: number;
  className?: string;
}

export function NodeDetailPanel({ node, nodes, edges, onNavigate, onClose, typeLabel = (t) => t || "その他", typeColor = () => "#64748b", maxPerGroup = 5, className = "" }: NodeDetailPanelProps) {
  const id = useId();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  if (!node)
    return (
      <aside className={["flex min-h-40 items-center justify-center rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500", className].join(" ")}>
        ノードを選ぶと、ここに詳細と関係が表示されます。
      </aside>
    );
  const relations = groupRelations(node.id, nodes, edges);
  const props = Object.entries(node.properties ?? {})
    .map(([k, v]) => [k, formatProperty(v)] as const)
    .filter((x): x is readonly [string, string] => x[1] !== null);
  const total = relations.reduce((a, g) => a + g.items.length, 0);
  const type = node.type ?? "";

  return (
    <aside aria-labelledby={`${id}-title`} className={["rounded-lg border border-slate-200 bg-white text-sm shadow-sm", className].join(" ")}>
      <header className="flex items-start gap-3 border-b border-slate-100 p-4">
        <span aria-hidden className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: typeColor(type) }} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-500">{typeLabel(type)}</p>
          <h3 id={`${id}-title`} className="break-words text-base font-semibold text-slate-900">
            {node.label}
          </h3>
        </div>
        {onClose && (
          <button type="button" aria-label="詳細を閉じる" onClick={onClose} className="-mr-1 -mt-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
            ✕
          </button>
        )}
      </header>
      <div className="space-y-4 p-4">
        {node.description && <p className="leading-relaxed text-slate-700">{node.description}</p>}
        {props.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            {props.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-slate-500">{k}</dt>
                <dd className="break-words text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <section aria-label="関係">
          <h4 className="mb-2 text-xs font-semibold text-slate-600">
            関係 <span className="font-normal text-slate-400">{total} 件</span>
          </h4>
          {relations.length === 0 ? (
            <p className="text-slate-500">ほかのノードとの関係はありません。</p>
          ) : (
            <ul className="space-y-3">
              {relations.map((g) => {
                const key = `${node.id}\u0000${g.direction}\u0000${g.label}`;
                const open = expanded[key] ?? false;
                const shown = open ? g.items : g.items.slice(0, maxPerGroup);
                return (
                  <li key={key}>
                    <p className="mb-1 text-xs text-slate-500">{g.direction === "out" ? `${g.label} →` : `← ${g.label}`}</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {shown.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => onNavigate?.(item.id)}
                            disabled={!onNavigate}
                            className="flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-0.5 text-xs text-slate-800 hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default disabled:hover:bg-transparent"
                          >
                            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: typeColor(item.type ?? "") }} />
                            <span className="truncate">{item.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {g.items.length > maxPerGroup && (
                      <button type="button" onClick={() => setExpanded((x) => ({ ...x, [key]: !open }))} className="mt-1 text-xs text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                        {open ? "閉じる" : `さらに ${g.items.length - maxPerGroup} 件`}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        {node.sources && node.sources.length > 0 && (
          <section aria-label="出典">
            <h4 className="mb-2 text-xs font-semibold text-slate-600">出典</h4>
            <ol className="space-y-2">
              {node.sources.map((s, i) => {
                const href = safeHref(s.url);
                return (
                  <li key={`${s.title}#${i}`} className="rounded-md bg-slate-50 px-3 py-2">
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-700 hover:underline">
                        {s.title}
                      </a>
                    ) : (
                      <span className="font-medium text-slate-800">{s.title}</span>
                    )}
                    {s.excerpt && <p className="mt-0.5 line-clamp-3 text-xs text-slate-600">{s.excerpt}</p>}
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </div>
    </aside>
  );
}
