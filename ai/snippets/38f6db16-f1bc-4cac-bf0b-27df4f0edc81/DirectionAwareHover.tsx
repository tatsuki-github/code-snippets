/**
 * DirectionAwareHover — カーソルが入ってきた方向から説明が滑り込み、出ていった方向へ抜ける画像カード
 *
 * 設計参考: Aceternity UI Direction Aware Hover
 * - 入った・出た方向は純粋関数 hoverDirection（中心からの角度で上・右・下・左の 4 方向）で判定する
 * - 説明は figcaption で、読み上げでは常に読める（見た目だけ隠す）。カードはフォーカスでき、フォーカス中は下から出す
 * - タッチ端末（hover: none）では説明を最初から表示し、ホバーできなくても中身が読める
 * - 滑り込みは「入口側へ置く → 次のフレームで 0 へ」の 2 段階。prefers-reduced-motion では移動せずフェードだけにする
 */

import { HTMLAttributes, ReactNode, useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type HoverDirection = "top" | "right" | "bottom" | "left";

/** 要素の中心から見た点の方向。縦横比を正規化してから角度で 4 分割する */
export function hoverDirection(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
): HoverDirection {
  const w = rect.width || 1;
  const h = rect.height || 1;
  const x = (clientX - rect.left - w / 2) * (w > h ? h / w : 1);
  const y = (clientY - rect.top - h / 2) * (h > w ? w / h : 1);
  const d = Math.round((Math.atan2(y, x) * (180 / Math.PI) + 180) / 90 + 3) % 4;
  return (["top", "right", "bottom", "left"] as const)[d];
}

const offsetFor = (d: HoverDirection) =>
  ({
    top: "translate(0, -100%)",
    right: "translate(100%, 0)",
    bottom: "translate(0, 100%)",
    left: "translate(-100%, 0)",
  })[d];

export interface DirectionAwareHoverProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "children"
> {
  imageUrl: string;
  imageAlt?: string;
  /** 説明（タイトル・価格など） */
  children: ReactNode;
}

export function DirectionAwareHover({
  imageUrl,
  imageAlt = "",
  children,
  className,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  ...rest
}: DirectionAwareHoverProps) {
  const [dir, setDir] = useState<HoverDirection>("bottom");
  const [shown, setShown] = useState(false);
  const raf = useRef(0);
  useEffect(
    () => () => {
      if (raf.current && typeof cancelAnimationFrame !== "undefined")
        cancelAnimationFrame(raf.current);
    },
    [],
  );
  const cancel = () => {
    if (raf.current && typeof cancelAnimationFrame !== "undefined")
      cancelAnimationFrame(raf.current);
    raf.current = 0;
  };

  const enter = (d: HoverDirection) => {
    cancel();
    setShown(false);
    setDir(d);
    if (typeof requestAnimationFrame === "undefined") {
      setShown(true);
      return;
    }
    // 入口側に置いた状態を一度描いてから、次のフレームで滑り込ませる
    raf.current = requestAnimationFrame(() => {
      raf.current = requestAnimationFrame(() => setShown(true));
    });
  };
  const leave = (d: HoverDirection) => {
    cancel();
    setDir(d);
    setShown(false);
  };

  return (
    <figure
      tabIndex={0}
      data-direction={dir}
      data-shown={shown ? "true" : "false"}
      className={cx(
        "group relative m-0 aspect-[4/3] w-72 overflow-hidden rounded-xl bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2",
        className,
      )}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        if (e.pointerType === "touch") return;
        enter(
          hoverDirection(
            e.currentTarget.getBoundingClientRect(),
            e.clientX,
            e.clientY,
          ),
        );
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        if (e.pointerType === "touch") return;
        leave(
          hoverDirection(
            e.currentTarget.getBoundingClientRect(),
            e.clientX,
            e.clientY,
          ),
        );
      }}
      onFocus={(e) => {
        onFocus?.(e);
        if (!shown) enter("bottom");
      }}
      onBlur={(e) => {
        onBlur?.(e);
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          leave("bottom");
      }}
      {...rest}
    >
      <style>{`@media (hover: none){[data-dah-caption]{transform:none!important;opacity:1!important}}@media (prefers-reduced-motion: reduce){[data-dah-caption]{transform:none!important;transition:opacity .2s!important}}`}</style>
      <img
        src={imageUrl}
        alt={imageAlt}
        className={cx(
          "h-full w-full object-cover transition-transform duration-300 motion-reduce:transition-none",
          shown && "scale-105",
        )}
        draggable={false}
      />
      <figcaption
        data-dah-caption=""
        className={cx(
          "absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/75 via-black/30 to-transparent p-4 text-white",
          shown ? "transition-all duration-300 ease-out" : "transition-none",
        )}
        style={{
          transform: shown ? "translate(0, 0)" : offsetFor(dir),
          opacity: shown ? 1 : 0,
        }}
      >
        {children}
      </figcaption>
    </figure>
  );
}
