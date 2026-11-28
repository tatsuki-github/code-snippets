/**
 * Slot / mergeProps / composeRefs / DataInteractive — 子要素に props を合成して「見た目は子、振る舞いは親」にする（asChild）
 *
 * 設計参考: Radix UI Slot, Base UI mergeProps・useRender, Headless UI DataInteractive
 * - Slot は自分の要素を作らず、唯一の子要素へ props を合成して描画する（Button asChild → <a> をボタンの見た目に）
 * - mergeProps: className は連結、style は後勝ちで合成、on〜 のイベントは両方を左から順に呼ぶ。その他は後勝ち
 * - composeRefs で親の ref と子自身の ref の両方に要素を渡す（React 19 は props.ref、18 は element.ref）
 * - DataInteractive は hover / focus / focus-visible / active を data 属性で出す（Tailwind の data-[hover]: で装飾）
 */

import {
  Children,
  cloneElement,
  CSSProperties,
  HTMLAttributes,
  isValidElement,
  ReactElement,
  ReactNode,
  Ref,
  RefCallback,
  useState,
  version,
} from "react";

type AnyProps = Record<string, unknown>;
type Handler = (...args: unknown[]) => unknown;

const isHandlerKey = (key: string) => /^on[A-Z]/.test(key);

/** 複数の props を 1 つにまとめる（左から順に重ね、右が勝つ） */
export function mergeProps<T extends AnyProps>(
  ...sources: (Partial<T> | AnyProps | null | undefined)[]
): T {
  const out: AnyProps = {};
  for (const src of sources) {
    if (!src) continue;
    for (const [key, value] of Object.entries(src)) {
      const prev = out[key];
      if (key === "className") {
        out[key] =
          [prev, value].filter((v) => typeof v === "string" && v).join(" ") ||
          undefined;
      } else if (key === "style") {
        out[key] =
          prev || value
            ? { ...(prev as CSSProperties), ...(value as CSSProperties) }
            : undefined;
      } else if (
        isHandlerKey(key) &&
        typeof prev === "function" &&
        typeof value === "function"
      ) {
        const a = prev as Handler;
        const b = value as Handler;
        out[key] = (...args: unknown[]) => {
          a(...args);
          return b(...args);
        };
      } else if (value !== undefined) {
        out[key] = value;
      } else if (!(key in out)) {
        out[key] = value;
      }
    }
  }
  return out as T;
}

/** 複数の ref（関数・オブジェクト）へ同じ要素を渡す ref を作る */
export function composeRefs<T>(
  ...refs: (Ref<T> | undefined | null)[]
): RefCallback<T> {
  return (node: T | null) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(node);
      else if (ref && typeof ref === "object")
        (ref as { current: T | null }).current = node;
    }
  };
}

/** 子要素が自分で持っている ref を取り出す */
export function childRefOf(child: ReactElement): Ref<unknown> | undefined {
  if (version.startsWith("18"))
    return (child as unknown as { ref?: Ref<unknown> }).ref;
  return (child.props as { ref?: Ref<unknown> }).ref;
}

export interface SlotProps extends HTMLAttributes<HTMLElement> {
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
  [dataAttr: `data-${string}`]: unknown;
}

export function Slot({ children, ref, ...slotProps }: SlotProps) {
  const only = Children.toArray(children).filter(isValidElement);
  if (only.length !== 1) return <>{children}</>;
  const child = only[0] as ReactElement<AnyProps>;
  const merged = mergeProps<AnyProps>(slotProps as AnyProps, child.props);
  delete merged.ref;
  const childRef = childRefOf(child);
  if (ref || childRef)
    merged.ref = composeRefs(ref, childRef as Ref<HTMLElement> | undefined);
  return cloneElement(child, merged);
}

export interface InteractiveState {
  hover: boolean;
  focus: boolean;
  focusVisible: boolean;
  active: boolean;
  disabled?: boolean;
}

/** 状態を data 属性に（false のものは付けない） */
export function interactiveDataAttrs(
  state: InteractiveState,
): Record<string, string | undefined> {
  const on = (v: boolean | undefined) => (v ? "" : undefined);
  return {
    "data-hover": on(state.hover && !state.disabled),
    "data-focus": on(state.focus),
    "data-focus-visible": on(state.focusVisible),
    "data-active": on(state.active && !state.disabled),
    "data-disabled": on(state.disabled),
  };
}

export interface DataInteractiveProps {
  children: ReactElement;
  disabled?: boolean;
}

export function DataInteractive({
  children,
  disabled = false,
}: DataInteractiveProps) {
  const [state, setState] = useState<InteractiveState>({
    hover: false,
    focus: false,
    focusVisible: false,
    active: false,
  });
  const set = (patch: Partial<InteractiveState>) =>
    setState((s) => ({ ...s, ...patch }));
  return (
    <Slot
      {...interactiveDataAttrs({ ...state, disabled })}
      onPointerEnter={() => set({ hover: true })}
      onPointerLeave={() => set({ hover: false, active: false })}
      onPointerDown={() => set({ active: true })}
      onPointerUp={() => set({ active: false })}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") set({ active: true });
      }}
      onKeyUp={() => set({ active: false })}
      onFocus={(e) => {
        let visible = true;
        try {
          visible = e.target.matches(":focus-visible");
        } catch {
          visible = true;
        }
        set({ focus: true, focusVisible: visible });
      }}
      onBlur={() => set({ focus: false, focusVisible: false, active: false })}
    >
      {children}
    </Slot>
  );
}
