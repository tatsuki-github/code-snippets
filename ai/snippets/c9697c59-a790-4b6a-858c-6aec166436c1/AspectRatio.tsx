/**
 * AspectRatio — 中身（動画・地図・画像・iframe）を決まった縦横比の枠に収める
 *
 * 設計参考: shadcn/ui AspectRatio, Vuetify v-responsive, Chakra UI AspectRatio
 * - CSS の aspect-ratio で枠の高さを幅から決める（画像の読み込み前でもレイアウトがずれない）
 * - 子は枠いっぱいに広げる（img / video / iframe は object-fit で収め方を選べる）
 * - ratio は「16 / 9」のような数値か "16:9" の文字列。maxHeight で縦長になりすぎるのを防ぐ
 */

import { ReactNode } from "react";

/** "16:9" / "4/3" / 1.5 を数値にする。不正なら 1 */
export function parseRatio(ratio: number | string): number {
  if (typeof ratio === "number") return ratio > 0 && Number.isFinite(ratio) ? ratio : 1;
  const m = /^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/.exec(ratio);
  if (!m) return 1;
  const v = Number(m[1]) / Number(m[2]);
  return v > 0 && Number.isFinite(v) ? v : 1;
}

interface AspectRatioProps {
  ratio?: number | string;
  children: ReactNode;
  fit?: "cover" | "contain";
  maxHeight?: string;
  className?: string;
}

export function AspectRatio({ ratio = 16 / 9, children, fit = "cover", maxHeight, className = "" }: AspectRatioProps) {
  return (
    <div
      style={{ aspectRatio: String(parseRatio(ratio)), maxHeight }}
      className={["relative w-full overflow-hidden [&>*]:absolute [&>*]:inset-0 [&>*]:h-full [&>*]:w-full", fit === "cover" ? "[&>img]:object-cover [&>video]:object-cover" : "[&>img]:object-contain [&>video]:object-contain", className].join(" ")}
    >
      {children}
    </div>
  );
}
