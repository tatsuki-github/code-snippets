/**
 * Portal / ClientOnly — 中身を body など別の場所へ描画する（重なり・overflow の影響を避ける）／ブラウザでだけ描画する
 *
 * 設計参考: Radix UI Portal, Material UI Portal・NoSsr, Chakra UI Portal・ClientOnly
 * - Portal は container（要素・取得関数・未指定なら document.body）へ createPortal する
 * - サーバー描画と最初のブラウザ描画では何も出さず、マウント後（useEffect）に出す。水和（hydration）の不一致が起きない
 * - disabled で Portal を使わずその場に描画する（テストや入れ子のポップアップ向け）
 * - ClientOnly は window や localStorage に依存する中身を、マウントまで fallback に置き換える
 */

import { ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

type ContainerLike = Element | DocumentFragment | null | undefined;
export type PortalContainer = ContainerLike | (() => ContainerLike);

/** container 指定を実際の要素にする（未指定は document.body、ブラウザ外は null） */
export function resolveContainer(
  container?: PortalContainer,
): Element | DocumentFragment | null {
  const value = typeof container === "function" ? container() : container;
  if (value) return value;
  return typeof document === "undefined" ? null : document.body;
}

/** マウント済みか（サーバー描画・最初の描画では false） */
export function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

export interface PortalProps {
  children?: ReactNode;
  container?: PortalContainer;
  /** true ならその場に描画する */
  disabled?: boolean;
}

export function Portal({ children, container, disabled = false }: PortalProps) {
  const [target, setTarget] = useState<Element | DocumentFragment | null>(null);
  useEffect(() => {
    if (!disabled) setTarget(resolveContainer(container));
  }, [container, disabled]);
  if (disabled) return <>{children}</>;
  return target ? createPortal(children, target) : null;
}

export interface ClientOnlyProps {
  /** 関数にすると、マウント後に初めて呼ばれる（中で window を触ってよい） */
  children?: ReactNode | (() => ReactNode);
  fallback?: ReactNode;
}

export function ClientOnly({ children, fallback = null }: ClientOnlyProps) {
  const mounted = useMounted();
  if (!mounted) return <>{fallback}</>;
  return <>{typeof children === "function" ? children() : children}</>;
}
