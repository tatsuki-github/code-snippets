/**
 * GraphSearch — グラフのノードを名前・別名で探して選ぶ検索ボックス（選ぶとグラフをそのノードへ寄せる用途）
 *
 * 設計参考: Neo4j Bloom の検索, Obsidian のクイックスイッチャー, WAI-ARIA Combobox（リスト型）
 * - 全角・半角、大文字・小文字、ひらがな・カタカナの違いを無視して一致させる（normalizeJa）
 * - 並びは 完全一致 → 前方一致 → 部分一致、同じなら名前の短い順。別名で当たったときは別名を添える
 * - ↑↓ で候補を移動、Enter で決定、Esc で閉じる。IME の変換中の Enter は決定にしない
 * - 一致した部分を <mark> で強調。種類の色と表示名を候補に出す
 */

import { KeyboardEvent, useId, useMemo, useState } from "react";

export interface SearchableNode {
  id: string;
  label: string;
  type?: string;
  aliases?: string[];
}

export interface SearchHit {
  node: SearchableNode;
  /** 一致した文字列（名前か別名） */
  matched: string;
  viaAlias: boolean;
  /** matched の中で一致した範囲 [開始, 終了) */
  range: [number, number];
  rank: number;
}

/** 1 文字ずつ正規化（NFKC・小文字・カタカナ→ひらがな）し、元の位置との対応も返す */
export function normalizeJa(text: string): { text: string; map: number[] } {
  let out = "";
  const map: number[] = [];
  let i = 0;
  for (const ch of text) {
    let n = ch.normalize("NFKC").toLowerCase();
    n = n.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
    for (let k = 0; k < n.length; k++) map.push(i);
    out += n;
    i += ch.length;
  }
  map.push(i);
  return { text: out, map };
}

/** 名前・別名で検索する。空の検索語は何も返さない */
export function searchNodes(nodes: SearchableNode[], query: string, limit = 8): SearchHit[] {
  const q = normalizeJa(query.trim()).text;
  if (!q) return [];
  const hits: SearchHit[] = [];
  for (const node of nodes) {
    let best: SearchHit | null = null;
    for (const [matched, viaAlias] of [[node.label, false] as const, ...(node.aliases ?? []).map((a) => [a, true] as const)]) {
      const { text, map } = normalizeJa(matched);
      const at = text.indexOf(q);
      if (at < 0) continue;
      const rank = (text === q ? 0 : at === 0 ? 1 : 2) + (viaAlias ? 0.5 : 0);
      if (!best || rank < best.rank) best = { node, matched, viaAlias, range: [map[at], map[at + q.length]], rank };
    }
    if (best) hits.push(best);
  }
  return hits.sort((a, b) => a.rank - b.rank || Array.from(a.node.label).length - Array.from(b.node.label).length || a.node.label.localeCompare(b.node.label, "ja")).slice(0, limit);
}

function Highlight({ text, range }: { text: string; range: [number, number] }) {
  return (
    <>
      {text.slice(0, range[0])}
      <mark className="rounded-sm bg-yellow-200 px-0 text-inherit">{text.slice(range[0], range[1])}</mark>
      {text.slice(range[1])}
    </>
  );
}

interface GraphSearchProps {
  nodes: SearchableNode[];
  onPick: (id: string) => void;
  placeholder?: string;
  label?: string;
  limit?: number;
  typeLabel?: (type: string) => string;
  typeColor?: (type: string) => string;
  /** 決定後に入力を空にする（既定 true） */
  clearOnPick?: boolean;
  className?: string;
}

export function GraphSearch({ nodes, onPick, placeholder = "ノードを検索（名前・別名）", label = "ノードを検索", limit = 8, typeLabel = (t) => t || "その他", typeColor = () => "#64748b", clearOnPick = true, className = "" }: GraphSearchProps) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const hits = useMemo(() => searchNodes(nodes, query, limit), [nodes, query, limit]);
  const expanded = open && query.trim() !== "";

  function pick(hit: SearchHit | undefined) {
    if (!hit) return;
    onPick(hit.node.id);
    setQuery(clearOnPick ? "" : hit.node.label);
    setOpen(false);
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return; // IME の変換確定は無視
    if (e.key === "ArrowDown") {
      setOpen(true);
      setActive((a) => (hits.length ? (a + 1) % hits.length : 0));
    } else if (e.key === "ArrowUp") {
      setOpen(true);
      setActive((a) => (hits.length ? (a - 1 + hits.length) % hits.length : 0));
    } else if (e.key === "Enter") pick(hits[active]);
    else if (e.key === "Escape") {
      if (expanded) setOpen(false);
      else setQuery("");
    } else return;
    e.preventDefault();
  }

  return (
    <div className={["relative", className].join(" ")}>
      <label htmlFor={`${id}-input`} className="sr-only">
        {label}
      </label>
      <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/30">
        <svg aria-hidden width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="shrink-0 text-slate-400">
          <circle cx={11} cy={11} r={7} />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id={`${id}-input`}
          role="combobox"
          aria-expanded={expanded}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={expanded && hits[active] ? `${id}-opt-${active}` : undefined}
          value={query}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="w-full bg-transparent py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
      </div>
      <ul id={`${id}-list`} role="listbox" aria-label={label} hidden={!expanded} className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg">
        {hits.length === 0 ? (
          <li className="px-3 py-2 text-slate-500">「{query.trim()}」に一致するノードはありません</li>
        ) : (
          hits.map((hit, i) => (
            <li
              key={hit.node.id}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => pick(hit)}
              onPointerEnter={() => setActive(i)}
              className={["flex cursor-pointer items-center gap-2 px-3 py-1.5", i === active ? "bg-blue-50" : ""].join(" ")}
            >
              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: typeColor(hit.node.type ?? "") }} />
              <span className="min-w-0 flex-1 truncate text-slate-900">
                {hit.viaAlias ? hit.node.label : <Highlight text={hit.node.label} range={hit.range} />}
                {hit.viaAlias && (
                  <span className="ml-1.5 text-xs text-slate-500">
                    （<Highlight text={hit.matched} range={hit.range} />）
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-slate-500">{typeLabel(hit.node.type ?? "")}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
