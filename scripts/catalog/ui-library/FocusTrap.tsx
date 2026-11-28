/**
 * FocusTrap — Tab キーのフォーカスを範囲内に閉じ込める（ダイアログ・ドロワーの中身）
 *
 * 設計参考: Mantine FocusTrap, Chakra UI FocusLock
 * - active の間、最後の要素で Tab → 最初へ、最初で Shift+Tab → 最後へ戻す。外へ出たフォーカスも引き戻す
 * - 開いたときは data-autofocus の要素 → initialFocus → 最初の操作可能な要素 → 枠自身の順にフォーカスする
 * - 閉じたら（active が false になる・アンマウント）開く前の要素へフォーカスを戻す（returnFocus）
 * - getFocusable は disabled・tabindex="-1"・hidden / inert の中の要素を除いて、Tab 順に並べて返す
 */

import { HTMLAttributes, ReactNode, RefObject, useEffect, useRef } from "react";

const FOCUSABLE = [
  "a[href]",
  "area[href]",
  "button",
  "input:not([type=hidden])",
  "select",
  "textarea",
  "iframe",
  "audio[controls]",
  "video[controls]",
  "summary",
  "[contenteditable]:not([contenteditable=false])",
  "[tabindex]",
].join(",");

/** 範囲内の Tab で移動できる要素（Tab 順） */
export function getFocusable(
  root: ParentNode | null | undefined,
): HTMLElement[] {
  if (!root) return [];
  const list = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => {
      if ((el as HTMLButtonElement).disabled) return false;
      if (el.getAttribute("tabindex") === "-1") return false;
      if (el.closest("[hidden],[inert],fieldset[disabled]")) return false;
      if (
        el instanceof HTMLInputElement &&
        el.type === "radio" &&
        el.name &&
        !el.checked
      ) {
        // ラジオは同じ name の中で選択中のもの（なければ最初）だけが Tab 対象
        const group = Array.from(
          root.querySelectorAll<HTMLInputElement>(
            `input[type=radio][name="${el.name}"]`,
          ),
        );
        if (group.some((r) => r.checked) || group[0] !== el) return false;
      }
      return true;
    },
  );
  const positive = list
    .filter((el) => el.tabIndex > 0)
    .sort((a, b) => a.tabIndex - b.tabIndex);
  return [...positive, ...list.filter((el) => el.tabIndex <= 0)];
}

/** Tab / Shift+Tab で次にフォーカスする要素（範囲の端で折り返す。端でなければ null = ブラウザに任せる） */
export function wrapTarget(
  items: HTMLElement[],
  current: Element | null,
  shift: boolean,
): HTMLElement | null {
  if (items.length === 0) return null;
  const first = items[0];
  const last = items[items.length - 1];
  const index = current ? items.indexOf(current as HTMLElement) : -1;
  if (index === -1) return shift ? last : first;
  if (shift && index === 0) return last;
  if (!shift && index === items.length - 1) return first;
  return null;
}

export interface FocusTrapProps extends HTMLAttributes<HTMLDivElement> {
  active?: boolean;
  children?: ReactNode;
  initialFocus?: RefObject<HTMLElement | null>;
  returnFocus?: boolean;
}

export function FocusTrap({
  active = true,
  children,
  initialFocus,
  returnFocus = true,
  onKeyDown,
  ...rest
}: FocusTrapProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!active || !root) return;
    const previous = document.activeElement as HTMLElement | null;
    const auto = root.querySelector<HTMLElement>("[data-autofocus]");
    const target =
      auto ?? initialFocus?.current ?? getFocusable(root)[0] ?? root;
    if (!root.contains(document.activeElement))
      target.focus({ preventScroll: true });

    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Node | null;
      if (t && !root.contains(t))
        (getFocusable(root)[0] ?? root).focus({ preventScroll: true });
    };
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      if (
        returnFocus &&
        previous &&
        typeof previous.focus === "function" &&
        previous.isConnected
      ) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [active, initialFocus, returnFocus]);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      data-focus-trap={active ? "active" : undefined}
      {...rest}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (!active || e.key !== "Tab" || e.defaultPrevented) return;
        const next = wrapTarget(
          getFocusable(ref.current),
          document.activeElement,
          e.shiftKey,
        );
        if (next) {
          e.preventDefault();
          next.focus();
        }
      }}
    >
      {children}
    </div>
  );
}
