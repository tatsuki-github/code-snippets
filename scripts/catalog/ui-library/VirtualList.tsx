/**
 * VirtualList — 固定高さ行のウィンドウ化リスト（数万件でも軽い）
 *
 * 設計参考: Vuetify v-virtual-scroll, Material UI の react-window 連携例（依存なしで実装）
 * - 表示範囲 ± overscan の行だけを描画し、全体の高さはスペーサーで維持
 * - 行の高さは固定（itemHeight）。可変高さが必要な場合は専用ライブラリを使う
 */

import { ReactNode, useState } from "react";

interface VirtualListProps<T> {
  items: T[];
  itemHeight: number;
  height: number;
  renderItem: (item: T, index: number) => ReactNode;
  getKey?: (item: T, index: number) => string | number;
  overscan?: number;
  className?: string;
}

export function VirtualList<T>({ items, itemHeight, height, renderItem, getKey, overscan = 4, className = "" }: VirtualListProps<T>) {
  const [scrollTop, setScrollTop] = useState(0);
  const start = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const end = Math.min(items.length, Math.ceil((scrollTop + height) / itemHeight) + overscan);

  return (
    <div role="list" tabIndex={0} aria-rowcount={items.length} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)} style={{ height }} className={["overflow-y-auto", className].join(" ")}>
      <div style={{ height: items.length * itemHeight, position: "relative" }}>
        {items.slice(start, end).map((item, i) => {
          const index = start + i;
          return (
            <div key={getKey ? getKey(item, index) : index} role="listitem" aria-posinset={index + 1} aria-setsize={items.length} style={{ position: "absolute", top: index * itemHeight, height: itemHeight, left: 0, right: 0 }}>
              {renderItem(item, index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
