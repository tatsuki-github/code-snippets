/**
 * useInfiniteScroll — 末尾の番兵要素が見えたら次ページを読み込むフック
 *
 * 設計参考: IntersectionObserver による無限スクロールの定番実装
 * - 戻り値の sentinelRef を一覧末尾の要素に付ける。loading 中・hasMore=false では発火しない
 * - rootMargin で先読み距離を調整
 */

import { useEffect, useRef } from "react";

interface Options {
  onLoadMore: () => void | Promise<void>;
  hasMore: boolean;
  loading: boolean;
  rootMargin?: string;
}

export function useInfiniteScroll({ onLoadMore, hasMore, loading, rootMargin = "200px" }: Options) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadRef = useRef(onLoadMore);
  loadRef.current = onLoadMore;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadRef.current();
      },
      { rootMargin }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loading, rootMargin]);

  return { sentinelRef };
}
