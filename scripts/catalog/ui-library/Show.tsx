/**
 * Show / For — 条件つき描画と、配列の描画を JSX で読みやすく書く（空のときの fallback 付き）
 *
 * 設計参考: Chakra UI Show・For, SolidJS Show・For
 * - Show は when が truthy なら children、そうでなければ fallback を出す。children を関数にすると when の値（null 以外）を受け取れる
 * - For は each の要素ごとに children(item, index) を呼ぶ。空・未定義なら fallback を出す
 * - For の key は getKey（なければ要素自身の key、それもなければ index）で付け、React の key 警告を出さない
 * - どちらも余計な DOM 要素を作らない（Fragment だけ）
 */

import { Fragment, isValidElement, Key, ReactNode } from "react";

/** Show が中身を出すか（0 や空文字は false 扱い） */
export const isShown = (when: unknown) => Boolean(when);

export interface ShowProps<T> {
  when: T;
  fallback?: ReactNode;
  children: ReactNode | ((value: NonNullable<T>) => ReactNode);
}

export function Show<T>({ when, fallback = null, children }: ShowProps<T>) {
  if (!isShown(when)) return <>{fallback}</>;
  return (
    <>
      {typeof children === "function"
        ? children(when as NonNullable<T>)
        : children}
    </>
  );
}

export interface ForProps<T> {
  each: readonly T[] | null | undefined;
  fallback?: ReactNode;
  getKey?: (item: T, index: number) => Key;
  children: (item: T, index: number) => ReactNode;
}

/** 描画する項目に key を付けて返す（テスト用に切り出し） */
export function keyedItems<T>(
  each: readonly T[],
  render: (item: T, index: number) => ReactNode,
  getKey?: (item: T, index: number) => Key,
): ReactNode[] {
  return each.map((item, index) => {
    const node = render(item, index);
    const key = getKey
      ? getKey(item, index)
      : isValidElement(node) && node.key != null
        ? node.key
        : index;
    return <Fragment key={key}>{node}</Fragment>;
  });
}

export function For<T>({
  each,
  fallback = null,
  getKey,
  children,
}: ForProps<T>) {
  if (!each || each.length === 0) return <>{fallback}</>;
  return <>{keyedItems(each, children, getKey)}</>;
}
