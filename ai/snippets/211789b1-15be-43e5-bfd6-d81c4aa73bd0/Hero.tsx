/**
 * Hero — ページ冒頭の大きな見出し・説明・ボタン・画像（ヒーローセクション）
 *
 * 設計参考: daisyUI Hero, Aceternity Hero Sections
 * - 型は 3 つ: center（中央寄せ）/ split（文章と画像を左右に。reverse で入れ替え）/ image（背景画像＋暗い幕）
 * - section に aria-labelledby で見出しを結ぶ。見出しの階層は headingLevel（既定 h1）で変えられる
 * - ボタンは actions で渡す（href があればリンク、なければ button）。primary / secondary の 2 種
 * - 背景画像は装飾なので CSS 背景にし、上に幕を重ねて文字のコントラストを保つ。登場は reduced-motion で止める
 */

import { ElementType, ReactNode, useId } from "react";

export interface HeroAction {
  label: string;
  href?: string;
  onClick?: () => void;
  variant?: "primary" | "secondary";
}

export type HeroVariant = "center" | "split" | "image";

/** 型ごとの外枠と文章ブロックのクラス */
export function heroLayout(variant: HeroVariant, reverse = false) {
  switch (variant) {
    case "split":
      return {
        outer: [
          "grid items-center gap-10 md:grid-cols-2",
          reverse ? "md:[&>*:first-child]:order-2" : "",
        ].join(" "),
        text: "text-left",
      };
    case "image":
      return {
        outer:
          "relative flex min-h-[22rem] items-center justify-center overflow-hidden rounded-2xl bg-cover bg-center",
        text: "relative max-w-2xl text-center text-white",
      };
    default:
      return {
        outer: "flex flex-col items-center",
        text: "max-w-2xl text-center",
      };
  }
}

interface HeroProps {
  variant?: HeroVariant;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: HeroAction[];
  /** split の右側・center の下に置く画像など */
  media?: ReactNode;
  /** image 型の背景（url(...) か グラデーション） */
  background?: string;
  reverse?: boolean;
  headingLevel?: 1 | 2 | 3;
  className?: string;
}

const BTN = {
  primary: "bg-slate-900 text-white hover:bg-slate-700",
  secondary:
    "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
} as const;

export function Hero({
  variant = "center",
  eyebrow,
  title,
  description,
  actions = [],
  media,
  background,
  reverse = false,
  headingLevel = 1,
  className = "",
}: HeroProps) {
  const id = useId();
  const H = `h${headingLevel}` as ElementType;
  const layout = heroLayout(variant, reverse);
  const onImage = variant === "image";

  const text = (
    <div className={[layout.text, "hero-rise space-y-5"].join(" ")}>
      {eyebrow && (
        <p
          className={[
            "text-sm font-semibold",
            onImage ? "text-sky-200" : "text-sky-600",
          ].join(" ")}
        >
          {eyebrow}
        </p>
      )}
      <H
        id={id}
        className={[
          "text-balance text-4xl font-bold tracking-tight [font-feature-settings:'palt'] md:text-5xl",
          onImage ? "text-white" : "text-slate-900",
        ].join(" ")}
      >
        {title}
      </H>
      {description && (
        <p
          className={[
            "text-lg leading-relaxed",
            onImage ? "text-slate-200" : "text-slate-600",
          ].join(" ")}
        >
          {description}
        </p>
      )}
      {actions.length > 0 && (
        <div
          className={[
            "flex flex-wrap gap-3",
            variant === "split" ? "" : "justify-center",
          ].join(" ")}
        >
          {actions.map((a) => {
            const cls = [
              "inline-flex items-center rounded-lg px-5 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2",
              BTN[a.variant ?? "primary"],
            ].join(" ");
            return a.href ? (
              <a
                key={a.label}
                href={a.href}
                onClick={a.onClick}
                className={cls}
              >
                {a.label}
              </a>
            ) : (
              <button
                key={a.label}
                type="button"
                onClick={a.onClick}
                className={cls}
              >
                {a.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <section
      aria-labelledby={id}
      className={["px-6 py-16", className].join(" ")}
    >
      <style>{`@keyframes hero-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}.hero-rise{animation:hero-rise 600ms ease-out both}@media (prefers-reduced-motion: reduce){.hero-rise{animation:none}}`}</style>
      <div
        className={["mx-auto max-w-6xl", layout.outer].join(" ")}
        style={onImage ? { backgroundImage: background } : undefined}
      >
        {onImage && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-slate-950/60"
          />
        )}
        <div
          className={
            onImage
              ? "relative px-6 py-16"
              : variant === "split"
                ? ""
                : "w-full flex flex-col items-center"
          }
        >
          {text}
        </div>
        {!onImage && media && (
          <div className={variant === "center" ? "mt-12 w-full max-w-4xl" : ""}>
            {media}
          </div>
        )}
      </div>
    </section>
  );
}
