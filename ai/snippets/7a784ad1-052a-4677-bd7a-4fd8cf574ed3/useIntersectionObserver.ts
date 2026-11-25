/**
 * useIntersectionObserver — 要素が画面（または指定した親）に入ったか・どれだけ見えているかを返すフック
 *
 * 設計参考: Mantine useIntersection, react-use useIntersection, usehooks-ts useIntersectionObserver
 * - 返り値の ref を要素に付けるだけで使える（コールバック ref なので、後から現れる要素にも効く）
 * - once で「一度見えたら監視をやめる」（画像の遅延読み込み・表示時アニメーション・閲覧計測）
 * - rootMargin で手前から先読み、threshold で「半分見えたら」などを指定
 * - IntersectionObserver がない環境（古いブラウザ・SSR）では initialIsIntersecting を返す
 */

import { useCallback, useEffect, useRef, useState } from "react";

interface Options {
  root?: Element | null;
  rootMargin?: string;
  threshold?: number | number[];
  once?: boolean;
  /** 監視できない環境での既定値（遅延読み込みなら true にして必ず表示させる） */
  initialIsIntersecting?: boolean;
}

export interface IntersectionState {
  isIntersecting: boolean;
  ratio: number;
  entry: IntersectionObserverEntry | null;
}

export function useIntersectionObserver<T extends Element = HTMLElement>({ root = null, rootMargin = "0px", threshold = 0, once = false, initialIsIntersecting = false }: Options = {}) {
  const [el, setEl] = useState<T | null>(null);
  const [state, setState] = useState<IntersectionState>({ isIntersecting: initialIsIntersecting, ratio: initialIsIntersecting ? 1 : 0, entry: null });
  const done = useRef(false);
  const key = Array.isArray(threshold) ? threshold.join(",") : String(threshold);

  useEffect(() => {
    if (!el || done.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setState((s) => ({ ...s, isIntersecting: initialIsIntersecting }));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        setState({ isIntersecting: entry.isIntersecting, ratio: entry.intersectionRatio, entry });
        if (once && entry.isIntersecting) {
          done.current = true;
          io.disconnect();
        }
      },
      { root, rootMargin, threshold }
    );
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [el, root, rootMargin, key, once]);

  const ref = useCallback((node: T | null) => setEl(node), []);
  return { ref, ...state };
}
