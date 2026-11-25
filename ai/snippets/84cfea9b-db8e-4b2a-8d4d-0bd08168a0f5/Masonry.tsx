/**
 * Masonry — 高さの違うカード・画像を隙間なく積むレイアウト（ギャラリー・ピンボード・カード一覧）
 *
 * 設計参考: Material UI Masonry・ImageList(variant="masonry"), Mantine の Masonry 例
 * - 子を「いちばん低い列」へ順に積む（CSS columns と違い、横方向に読む順＝左上から右へ並ぶ）
 * - 列数は columns（固定）か、minColumnWidth と要素の幅から自動計算する（ResizeObserver）
 * - 高さが分からない SSR / 初回描画では、子を縦に並べて表示する（幅と高さを測ってから詰め直す）
 * - 読み上げ・Tab の順番は元の並び順のまま（DOM の順を変えないよう、列ではなく絶対配置で並べる）
 */

import { Children, ReactNode, useLayoutEffect, useRef, useState } from "react";

interface MasonryProps {
  children: ReactNode;
  columns?: number;
  /** 自動計算するときの列の最小幅（px） */
  minColumnWidth?: number;
  gap?: number;
  className?: string;
}

/** 各要素の高さから、配置（列・top）と全体の高さを求める */
export function layoutMasonry(heights: number[], columns: number, gap: number) {
  const colHeights = new Array(Math.max(1, columns)).fill(0);
  const positions = heights.map((h) => {
    const col = colHeights.indexOf(Math.min(...colHeights));
    const top = colHeights[col];
    colHeights[col] += h + gap;
    return { col, top };
  });
  return { positions, height: Math.max(0, Math.max(...colHeights) - gap) };
}

export const columnsFor = (width: number, minColumnWidth: number, gap: number) => Math.max(1, Math.floor((width + gap) / (minColumnWidth + gap)));

export function Masonry({ children, columns, minColumnWidth = 220, gap = 16, className = "" }: MasonryProps) {
  const items = Children.toArray(children);
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<number[] | null>(null);
  const cols = columns ?? (width ? columnsFor(width, minColumnWidth, gap) : 1);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      setWidth(root.clientWidth);
      const hs = itemRefs.current.slice(0, items.length).map((el) => el?.offsetHeight ?? 0);
      setHeights((cur) => (cur && cur.length === hs.length && cur.every((h, i) => h === hs[i]) ? cur : hs));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    itemRefs.current.slice(0, items.length).forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [items.length]);

  const colWidth = width ? (width - gap * (cols - 1)) / cols : 0;
  const measured = heights && width > 0 && heights.some((h) => h > 0);
  const layout = measured ? layoutMasonry(heights, cols, gap) : null;

  return (
    <div ref={rootRef} className={["relative", className].join(" ")} style={layout ? { height: layout.height } : undefined}>
      {items.map((child, i) => (
        // 測る前（SSR・初回）は縦に並べるだけ。測った後は同じ要素を絶対配置に切り替える（DOM を作り直さないので監視が続く）
        <div
          key={i}
          ref={(el) => {
            itemRefs.current[i] = el;
          }}
          style={layout ? { position: "absolute", top: layout.positions[i].top, left: layout.positions[i].col * (colWidth + gap), width: colWidth } : { marginBottom: gap }}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
