/**
 * VideoText — 文字の形に動画（または画像・グラデーション）を流し込んだ大見出し
 *
 * 設計参考: Magic UI Video Text
 * - 文字を描いた SVG を data URI にして CSS mask-image に使い、その下に置いた動画・画像・グラデーションを文字の形に切り抜く（textMaskUrl）
 * - 枠の縦横比は文字幅の見積もり（全角 1em・半角は約 0.6em: estimateTextWidth）から決め、mask-size: contain で収める
 * - 動画は描画後（useEffect の後）にだけ置くので SSR でも安全。muted / loop / playsInline で自動再生する
 * - 文字は sr-only で 1 回だけ読ませ、動画などの中身は装飾として aria-hidden
 * - prefers-reduced-motion では動画を自動再生せず（poster の静止画）、グラデーションも動かさない
 */

import { CSSProperties, ElementType, useEffect, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(Boolean(mq.matches));
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** 文字列の幅の見積もり（px）。全角は 1em、半角英大文字は 0.7em、その他の半角は 0.58em、空白は 0.3em */
export function estimateTextWidth(text: string, fontSize: number): number {
  let em = 0;
  for (const ch of Array.from(text)) {
    if (/\s/.test(ch)) em += 0.3;
    else if (/[A-Z]/.test(ch)) em += 0.7;
    else if (/[\x21-\x7e]/.test(ch)) em += 0.58;
    else em += 1;
  }
  return Math.max(1, Math.round(em * fontSize));
}

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};
const escapeXml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => XML_ESCAPES[c] ?? c);

export interface MaskOptions {
  fontSize?: number;
  fontWeight?: number | string;
  fontFamily?: string;
}

/** 文字を白で描いた SVG の data URI（mask-image に使う）と、その縦横 */
export function textMaskUrl(
  text: string,
  opts: MaskOptions = {},
): { url: string; width: number; height: number } {
  const fontSize = opts.fontSize ?? 120;
  const width = estimateTextWidth(text, fontSize) + Math.round(fontSize * 0.2);
  const height = Math.round(fontSize * 1.3);
  const family = escapeXml(
    opts.fontFamily ?? "system-ui, 'Hiragino Sans', 'Noto Sans JP', sans-serif",
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="${fontSize}" font-weight="${escapeXml(String(opts.fontWeight ?? 900))}" font-family="${family}" fill="white">${escapeXml(text)}</text></svg>`;
  return {
    url: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    width,
    height,
  };
}

export interface VideoTextProps extends MaskOptions {
  children: string;
  /** 動画の URL（mp4 / webm など） */
  src?: string;
  poster?: string;
  /** 動画の代わりに流し込む画像の URL（data URI 可） */
  image?: string;
  /** 動画・画像が無いときのグラデーション */
  gradient?: string;
  as?: ElementType;
  className?: string;
}

export function VideoText({
  children,
  src,
  poster,
  image,
  gradient = "linear-gradient(120deg, #0ea5e9, #6366f1, #ec4899, #f59e0b, #0ea5e9)",
  fontSize = 120,
  fontWeight = 900,
  fontFamily,
  as: Tag = "div",
  className,
}: VideoTextProps) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const mask = textMaskUrl(children, { fontSize, fontWeight, fontFamily });
  const maskStyle: CSSProperties = {
    aspectRatio: `${mask.width} / ${mask.height}`,
    maskImage: mask.url,
    WebkitMaskImage: mask.url,
    maskSize: "contain",
    WebkitMaskSize: "contain",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskPosition: "center",
    WebkitMaskPosition: "center",
  };
  return (
    <>
      <Tag className={cx("relative w-full", className)}>
        <span className="sr-only">{children}</span>
        <span
          aria-hidden="true"
          data-testid="video-text-mask"
          className="relative block w-full overflow-hidden"
          style={maskStyle}
        >
          {src ? (
            mounted ? (
              <video
                key={reduced ? "still" : "play"}
                className="absolute inset-0 h-full w-full object-cover"
                src={src}
                poster={poster}
                autoPlay={!reduced}
                muted
                loop
                playsInline
                preload="auto"
              />
            ) : (
              <span
                className="absolute inset-0 block"
                style={{
                  background: poster
                    ? `center / cover url("${poster}")`
                    : gradient,
                }}
              />
            )
          ) : image ? (
            <span
              className="absolute inset-0 block"
              style={{
                backgroundImage: `url("${image}")`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            />
          ) : (
            <span
              data-vdt-fill=""
              className="absolute inset-0 block"
              style={{
                backgroundImage: gradient,
                backgroundSize: "200% 100%",
                animationName: reduced ? undefined : "vdt-pan",
                animationDuration: "6s",
                animationTimingFunction: "linear",
                animationIterationCount: "infinite",
              }}
            />
          )}
        </span>
      </Tag>
      <style>{`@keyframes vdt-pan{to{background-position:200% 50%}}@media (prefers-reduced-motion: reduce){[data-vdt-fill]{animation:none!important}}`}</style>
    </>
  );
}
