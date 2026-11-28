/**
 * VisuallyHidden — 画面には出さず、読み上げにだけ伝える文字（アイコンだけのボタンの名前など）
 *
 * 設計参考: Radix UI VisuallyHidden・AccessibleIcon, Mantine VisuallyHidden, Chakra UI VisuallyHidden
 * - display: none と違い読み上げ対象のまま、1px に縮めて切り抜く（Tailwind の sr-only と同じ考え方）
 * - focusable にするとフォーカス中だけ見える（「本文へスキップ」のようなリンク向け）
 * - AccessibleIcon は子のアイコン（SVG）を aria-hidden にし、label を隠し文字として添える
 * - スタイルは inline で持つので Tailwind の有無に関係なく効く
 */

import {
  cloneElement,
  CSSProperties,
  ElementType,
  FocusEvent,
  HTMLAttributes,
  isValidElement,
  ReactElement,
  ReactNode,
  useState,
} from "react";

/** 視覚的に隠すためのスタイル（読み上げには残る） */
export const visuallyHiddenStyle: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  border: 0,
};

/** 表示中かどうかで使うスタイルを決める（フォーカス中の focusable は隠さない） */
export const hiddenStyleFor = (focusable: boolean, focused: boolean) =>
  focusable && focused ? undefined : visuallyHiddenStyle;

export interface VisuallyHiddenProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  /** as="a" のときのリンク先（スキップリンクなど） */
  href?: string;
  /** フォーカス中だけ見えるようにする */
  focusable?: boolean;
  children?: ReactNode;
}

export function VisuallyHidden({
  as: Tag = "span",
  focusable = false,
  style,
  onFocus,
  onBlur,
  children,
  ...rest
}: VisuallyHiddenProps) {
  const [focused, setFocused] = useState(false);
  const hidden = hiddenStyleFor(focusable, focused);
  return (
    <Tag
      {...rest}
      data-visually-hidden={hidden ? "" : undefined}
      style={hidden ? { ...style, ...hidden } : style}
      onFocus={(e: FocusEvent<HTMLElement>) => {
        onFocus?.(e);
        if (focusable) setFocused(true);
      }}
      onBlur={(e: FocusEvent<HTMLElement>) => {
        onBlur?.(e);
        if (focusable) setFocused(false);
      }}
    >
      {children}
    </Tag>
  );
}

export interface AccessibleIconProps {
  /** 読み上げに伝える名前（例: 「設定」） */
  label: string;
  children: ReactElement<Record<string, unknown>>;
}

export function AccessibleIcon({ label, children }: AccessibleIconProps) {
  const icon = isValidElement(children)
    ? cloneElement(children, { "aria-hidden": true, focusable: "false" })
    : children;
  return (
    <>
      {icon}
      <VisuallyHidden>{label}</VisuallyHidden>
    </>
  );
}
