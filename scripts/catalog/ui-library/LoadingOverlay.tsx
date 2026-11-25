/**
 * LoadingOverlay — 領域（カード・表・フォーム）や画面全体を覆って「処理中」を示し、操作を止める
 *
 * 設計参考: Mantine LoadingOverlay, Material UI Backdrop, Ant Design Spin(spinning + children)
 * - visible の間は中身に inert を付け、クリック・Tab・読み上げが届かないようにする
 * - 一瞬で終わる処理でチラつかないよう、delay ms 経ってから表示する。
 *   一度出たら最低 minDuration ms は出し続ける（出てすぐ消える点滅を防ぐ）
 * - fullScreen で画面全体（fixed）。読み上げには aria-busy と role="status" のラベルで伝える
 */

import { ReactNode, useEffect, useRef, useState } from "react";

interface LoadingOverlayProps {
  visible: boolean;
  children?: ReactNode;
  label?: string;
  delay?: number;
  minDuration?: number;
  fullScreen?: boolean;
  /** 背景の濃さ（Tailwind のクラス） */
  backdropClassName?: string;
  className?: string;
}

/** delay と minDuration を考慮した「いま表示するか」 */
export function useDelayedVisible(visible: boolean, delay: number, minDuration: number): boolean {
  const [shown, setShown] = useState(false);
  const shownAt = useRef(0);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    if (visible && !shown) {
      t = setTimeout(() => {
        shownAt.current = Date.now();
        setShown(true);
      }, delay);
    } else if (!visible && shown) {
      const rest = Math.max(0, minDuration - (Date.now() - shownAt.current));
      t = setTimeout(() => setShown(false), rest);
    }
    return () => clearTimeout(t);
  }, [visible, shown, delay, minDuration]);
  return shown;
}

export function LoadingOverlay({ visible, children, label = "読み込み中", delay = 200, minDuration = 400, fullScreen = false, backdropClassName = "bg-white/70", className = "" }: LoadingOverlayProps) {
  const shown = useDelayedVisible(visible, delay, minDuration);
  const contentRef = useRef<HTMLDivElement>(null);

  // React 18 では inert を属性として渡せないため、DOM に直接付ける
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (visible) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }, [visible]);

  const overlay = shown && (
    <div className={[fullScreen ? "fixed" : "absolute", "inset-0 z-40 flex items-center justify-center", backdropClassName].join(" ")}>
      <div role="status" className="flex flex-col items-center gap-2 text-sm text-slate-700">
        <span aria-hidden className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600 motion-reduce:animate-none" />
        <span>{label}</span>
      </div>
    </div>
  );

  if (fullScreen && !children) return overlay || null;
  return (
    <div aria-busy={visible || undefined} className={["relative", className].join(" ")}>
      <div ref={contentRef}>{children}</div>
      {overlay}
    </div>
  );
}
