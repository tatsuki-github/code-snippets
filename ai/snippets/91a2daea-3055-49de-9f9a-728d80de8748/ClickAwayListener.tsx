/**
 * ClickAwayListener / useClickAway — 要素の外側を押したことを知らせる（メニュー・ポップアップを閉じる）
 *
 * 設計参考: Material UI ClickAwayListener, Mantine useClickOutside
 * - 子要素（1 つ）に ref を付け、document で pointerdown（または click / touchstart）を見張る
 * - 開いたクリックそのもので閉じないよう、見張りは次のタスク（setTimeout 0）から始める
 * - ignore に渡した要素（開くボタンなど）や、Portal で外に出した中身（refs に追加）は「内側」とみなす
 * - enabled=false で見張りを止める。破棄時にリスナーとタイマーを必ず解放する
 */

import {
  cloneElement,
  isValidElement,
  ReactElement,
  Ref,
  RefObject,
  useEffect,
  useRef,
  version,
} from "react";

type Target = RefObject<Element | null> | Element | null | undefined;
export type ClickAwayEvent =
  "pointerdown" | "mousedown" | "click" | "touchstart";

const toElement = (t: Target): Element | null =>
  !t
    ? null
    : typeof Element !== "undefined" && t instanceof Element
      ? t
      : (t as RefObject<Element | null>).current;

/** target が elements のどれの中にも無ければ true（文書から外れた要素は外側とみなさない） */
export function isOutside(
  target: EventTarget | null,
  elements: (Element | null)[],
): boolean {
  if (!target || !(target as Node).nodeType) return false;
  const node = target as Node;
  if (!node.isConnected) return false;
  return elements.every((el) => !el || !el.contains(node));
}

export interface UseClickAwayOptions {
  events?: ClickAwayEvent[];
  enabled?: boolean;
}

export function useClickAway(
  targets: Target | Target[],
  handler: (event: Event) => void,
  { events = ["pointerdown"], enabled = true }: UseClickAwayOptions = {},
) {
  const handlerRef = useRef(handler);
  const targetsRef = useRef(targets);
  useEffect(() => {
    handlerRef.current = handler;
    targetsRef.current = targets;
  });
  const key = events.join(",");

  useEffect(() => {
    if (!enabled) return;
    const names = key.split(",") as ClickAwayEvent[];
    const listener = (e: Event) => {
      const list = Array.isArray(targetsRef.current)
        ? targetsRef.current
        : [targetsRef.current];
      if (isOutside(e.target, list.map(toElement))) handlerRef.current(e);
    };
    const timer = setTimeout(() =>
      names.forEach((n) => document.addEventListener(n, listener)),
    );
    return () => {
      clearTimeout(timer);
      names.forEach((n) => document.removeEventListener(n, listener));
    };
  }, [enabled, key]);
}

export interface ClickAwayListenerProps {
  children: ReactElement<{ ref?: Ref<Element> }>;
  onClickAway: (event: Event) => void;
  events?: ClickAwayEvent[];
  enabled?: boolean;
  /** 内側とみなす追加の要素（開くボタン・Portal の中身） */
  ignore?: RefObject<Element | null>[];
}

export function ClickAwayListener({
  children,
  onClickAway,
  events,
  enabled = true,
  ignore = [],
}: ClickAwayListenerProps) {
  const ref = useRef<Element | null>(null);
  useClickAway([ref, ...ignore], onClickAway, { events, enabled });
  if (!isValidElement(children)) return children;
  const own = (
    version.startsWith("18")
      ? (children as unknown as { ref?: Ref<Element> }).ref
      : children.props.ref
  ) as Ref<Element> | undefined;
  return cloneElement(children, {
    ref: (el: Element | null) => {
      ref.current = el;
      if (typeof own === "function") own(el);
      else if (own && typeof own === "object")
        (own as { current: Element | null }).current = el;
    },
  });
}
