/**
 * BackgroundImage — 背景画像の上に見出しやボタンを重ねる枠（ヒーロー・カード・バナー）
 *
 * 設計参考: Mantine BackgroundImage, Mantine Overlay
 * - background-image に url() を当て、cover / 中央寄せで敷く。角丸（radius）と最小の高さを指定できる
 * - overlay で暗幕（色・不透明度・グラデーション）を重ね、上の文字を読みやすくする（暗幕は aria-hidden）
 * - 画像の読み込みに失敗したら fallbackColor で塗り、data-status="error" を付ける（Image オブジェクトで先読みして判定）
 * - 背景は装飾扱い。意味のある画像なら aria-label と role="img" を付けるか、本文側で説明する。url の引用符は cssUrl で逃がす
 */

import {
  CSSProperties,
  HTMLAttributes,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

/** CSS の url() に安全に入れる（引用符・改行・バックスラッシュを逃がす） */
export function cssUrl(src: string): string {
  return `url("${src
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\n\r]/g, "")}")`;
}

export type Radius = "none" | "sm" | "md" | "lg" | "xl" | number;

export function radiusValue(r: Radius): string | number {
  if (typeof r === "number") return r;
  return { none: 0, sm: 4, md: 8, lg: 16, xl: 24 }[r];
}

export interface BackgroundOverlay {
  color?: string;
  /** 0〜1 */
  opacity?: number;
  /** 指定すると color より優先（例: "linear-gradient(to top, rgba(0,0,0,.7), transparent)"） */
  gradient?: string;
}

export interface BackgroundImageProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "children"
> {
  src: string;
  children?: ReactNode;
  radius?: Radius;
  overlay?: BackgroundOverlay;
  /** 読み込み失敗時・読み込み前の背景色 */
  fallbackColor?: string;
  minHeight?: number | string;
  /** background-position */
  position?: string;
  onLoadError?: () => void;
}

export function BackgroundImage({
  src,
  children,
  radius = "md",
  overlay,
  fallbackColor = "#cbd5e1",
  minHeight,
  position = "center",
  onLoadError,
  className = "",
  style,
  ...rest
}: BackgroundImageProps) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(
    "loading",
  );
  // 毎回作り直される関数で読み込み直さないよう、最新のコールバックは ref で持つ
  const onErrorRef = useRef(onLoadError);
  onErrorRef.current = onLoadError;

  useEffect(() => {
    setStatus("loading");
    if (typeof Image === "undefined" || !src) return;
    let alive = true;
    const img = new Image();
    img.onload = () => alive && setStatus("loaded");
    img.onerror = () => {
      if (!alive) return;
      setStatus("error");
      onErrorRef.current?.();
    };
    img.src = src;
    return () => {
      alive = false;
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);

  const failed = status === "error";
  const box: CSSProperties = {
    backgroundColor: fallbackColor,
    backgroundImage: failed ? undefined : cssUrl(src),
    backgroundSize: "cover",
    backgroundPosition: position,
    backgroundRepeat: "no-repeat",
    borderRadius: radiusValue(radius),
    minHeight,
    ...style,
  };

  return (
    <div
      {...rest}
      data-status={status}
      className={["relative isolate overflow-hidden", className].join(" ")}
      style={box}
    >
      {overlay && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            background: overlay.gradient ?? overlay.color ?? "#000",
            opacity: overlay.gradient ? 1 : (overlay.opacity ?? 0.45),
          }}
        />
      )}
      {children}
    </div>
  );
}
