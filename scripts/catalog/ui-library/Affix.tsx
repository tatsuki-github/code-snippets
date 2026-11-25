/**
 * Affix — スクロールして所定の位置に来たら画面に貼り付く要素（表の操作バー・目次・購入ボタン）
 *
 * 設計参考: Ant Design Affix, Mantine Affix
 * - CSS の position: sticky で足りる場面が多いが、sticky は「親の外へ出られない」「overflow: hidden の祖先で効かない」。
 *   Affix は貼り付いたら position: fixed に切り替えるので、どこに置いても画面に残る
 * - 元の場所には同じ高さの空き（placeholder）を残し、貼り付いた瞬間に下の内容がずれない
 * - offsetTop / offsetBottom で上端・下端どちらに貼るかを指定。onChange で貼り付き状態を通知
 * - 位置の監視は IntersectionObserver（スクロールのたびに計算しない）。幅は ResizeObserver で追従
 */

import { ReactNode, useEffect, useRef, useState } from "react";

interface AffixProps {
  children: ReactNode;
  offsetTop?: number;
  /** 指定すると下端に貼り付く（offsetTop より優先） */
  offsetBottom?: number;
  onChange?: (affixed: boolean) => void;
  zIndex?: number;
  className?: string;
}

/** 観測用の要素の位置から「貼り付くか」を判定する（上端貼り付け: 上端が offset より上に出たら） */
export function shouldAffix(rect: { top: number; bottom: number }, viewportHeight: number, offsetTop: number, offsetBottom?: number): boolean {
  if (offsetBottom !== undefined) return rect.bottom > viewportHeight - offsetBottom;
  return rect.top < offsetTop;
}

export function Affix({ children, offsetTop = 0, offsetBottom, onChange, zIndex = 30, className = "" }: AffixProps) {
  const placeholderRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [affixed, setAffixed] = useState(false);
  const [box, setBox] = useState<{ width: number; height: number; left: number } | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const ph = placeholderRef.current;
    if (!ph) return;
    const update = () => {
      const r = ph.getBoundingClientRect();
      const next = shouldAffix(r, window.innerHeight, offsetTop, offsetBottom);
      const content = contentRef.current;
      setBox({ width: r.width, height: content?.offsetHeight ?? r.height, left: r.left });
      setAffixed(next);
    };
    update();
    const bottomMode = offsetBottom !== undefined;
    // 観測範囲をずらし、境界を越えた瞬間に通知を受ける
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(update, {
            rootMargin: bottomMode ? `0px 0px ${-(offsetBottom ?? 0)}px 0px` : `${-offsetTop}px 0px 0px 0px`,
            threshold: [0, 1],
          })
        : null;
    io?.observe(ph);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(ph);
    if (contentRef.current) ro?.observe(contentRef.current);
    window.addEventListener("resize", update);
    // IntersectionObserver が使えない環境ではスクロールで判定する
    if (!io) window.addEventListener("scroll", update, { passive: true });
    return () => {
      io?.disconnect();
      ro?.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update);
    };
  }, [offsetTop, offsetBottom]);

  // 貼り付き状態が変わったときだけ通知する（初回の false は通知しない）
  const notified = useRef(false);
  useEffect(() => {
    if (!notified.current && !affixed) return;
    notified.current = true;
    onChangeRef.current?.(affixed);
  }, [affixed]);

  const fixedStyle = affixed && box ? { position: "fixed" as const, zIndex, width: box.width, left: box.left, ...(offsetBottom !== undefined ? { bottom: offsetBottom } : { top: offsetTop }) } : undefined;

  return (
    <div ref={placeholderRef} style={affixed && box ? { height: box.height } : undefined}>
      <div ref={contentRef} data-affixed={affixed || undefined} style={fixedStyle} className={className}>
        {children}
      </div>
    </div>
  );
}
