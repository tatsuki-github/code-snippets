/**
 * Direction — 文字の向き（左から右 ltr / 右から左 rtl）をアプリ全体に伝える
 *
 * 設計参考: shadcn/ui Direction
 * - DirectionProvider の direction を useDirection で読む。メニューやスライダーなど矢印キーで動く部品の向きを合わせるのに使う
 * - logicalArrow は ArrowLeft / ArrowRight を rtl では入れ替えて「前へ / 次へ」に直す
 * - syncDocument を付けると <html dir> も合わせ、外したら元に戻す
 * - レイアウトは Tailwind の論理プロパティ（ms- / me- / ps- / pe- / start- / end-）や rtl: で向きに追従させる
 */

import { createContext, ReactNode, useContext, useEffect } from "react";

export type Direction = "ltr" | "rtl";

const DirectionContext = createContext<Direction>("ltr");

export interface DirectionProviderProps {
  direction: Direction;
  /** <html dir> も合わせる（外したら元の値に戻す） */
  syncDocument?: boolean;
  children: ReactNode;
}

export function DirectionProvider({
  direction,
  syncDocument = false,
  children,
}: DirectionProviderProps) {
  useEffect(() => {
    if (!syncDocument || typeof document === "undefined") return;
    const html = document.documentElement;
    const prev = html.getAttribute("dir");
    html.setAttribute("dir", direction);
    return () => {
      if (prev === null) html.removeAttribute("dir");
      else html.setAttribute("dir", prev);
    };
  }, [direction, syncDocument]);
  return (
    <DirectionContext.Provider value={direction}>
      {children}
    </DirectionContext.Provider>
  );
}

/** いまの文字の向き。Provider がなければ ltr */
export const useDirection = () => useContext(DirectionContext);

/** 横の矢印キーを「前へ / 次へ」に直す。rtl では左右が入れ替わる。それ以外のキーは null */
export function logicalArrow(
  key: string,
  direction: Direction,
): "prev" | "next" | null {
  if (key !== "ArrowLeft" && key !== "ArrowRight") return null;
  const forward = key === "ArrowRight";
  return (direction === "rtl" ? !forward : forward) ? "next" : "prev";
}

/** 言語コードから向きを推定する（アラビア語・ヘブライ語・ペルシア語・ウルドゥー語など） */
export function directionOf(locale: string): Direction {
  const lang = locale.toLowerCase().split(/[-_]/)[0];
  return [
    "ar",
    "he",
    "iw",
    "fa",
    "ur",
    "ps",
    "sd",
    "ug",
    "yi",
    "dv",
    "ckb",
  ].includes(lang)
    ? "rtl"
    : "ltr";
}
