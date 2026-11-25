/**
 * useElementSize — 要素の幅・高さを ResizeObserver で追い続けるフック（コンテナ幅で表示を切り替える）
 *
 * 設計参考: Mantine useElementSize・useResizeObserver, usehooks-ts useResizeObserver
 * - 画面幅ではなく「その部品が置かれた枠の幅」で判断できる（サイドバーの開閉・分割ペインでも正しい）
 * - box で content-box / border-box を選べる。値は小数を丸める（1px 未満の揺れで再描画しない）
 * - 同じ値なら state を更新しない。requestAnimationFrame でまとめて更新する
 *   （"ResizeObserver loop completed with undelivered notifications" を出さない）
 * - SSR・ResizeObserver がない環境では { width: 0, height: 0 }
 */

import { useCallback, useEffect, useState } from "react";

export interface ElementSize {
  width: number;
  height: number;
}

/** ResizeObserverEntry から指定の箱の大きさを取り出す（古いブラウザの contentRect にも対応） */
export function sizeFromEntry(entry: Pick<ResizeObserverEntry, "contentRect"> & Partial<Pick<ResizeObserverEntry, "borderBoxSize" | "contentBoxSize">>, box: "content-box" | "border-box"): ElementSize {
  const list = box === "border-box" ? entry.borderBoxSize : entry.contentBoxSize;
  const first = Array.isArray(list) ? list[0] : (list as unknown as ResizeObserverSize | undefined);
  if (first) return { width: Math.round(first.inlineSize), height: Math.round(first.blockSize) };
  return { width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) };
}

export function useElementSize<T extends Element = HTMLElement>(box: "content-box" | "border-box" = "content-box") {
  const [el, setEl] = useState<T | null>(null);
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });

  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const next = sizeFromEntry(entry, box);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSize((cur) => (cur.width === next.width && cur.height === next.height ? cur : next)));
    });
    ro.observe(el, { box });
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [el, box]);

  const ref = useCallback((node: T | null) => setEl(node), []);
  return { ref, ...size };
}
