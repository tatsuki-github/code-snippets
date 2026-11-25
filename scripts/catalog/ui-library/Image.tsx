/**
 * Image — 読み込み中のプレースホルダー・失敗時の代替表示・遅延読み込み・縦横比固定を備えた画像
 *
 * 設計参考: Ant Design Image(fallback・placeholder), Mantine Image, Vuetify v-img, Chakra UI Image
 * - 読み込みが終わるまで灰色の枠（またはぼかし用の小さい画像 placeholderSrc）を出し、終わったらフェードイン
 * - 読み込みに失敗したら fallbackSrc → それも無ければ「画像を表示できません」の枠（alt を表示）
 * - ratio を指定すると枠の縦横比を固定し、読み込み中・失敗時もレイアウトがずれない（CLS 対策）
 * - 既定で loading="lazy" / decoding="async"。SSR で既に読み込み済み（complete）の画像も正しく扱う
 * - 装飾画像は alt="" を渡す（読み上げ対象外）
 */

import { ImgHTMLAttributes, useEffect, useRef, useState } from "react";

type Status = "loading" | "loaded" | "error";

interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt"> {
  src: string;
  alt: string;
  fallbackSrc?: string;
  placeholderSrc?: string;
  /** 幅 / 高さ（16 / 9 など） */
  ratio?: number;
  fit?: "cover" | "contain";
  rounded?: boolean;
  wrapperClassName?: string;
}

/** 失敗時に次に試す src（無ければ null） */
export function nextSource(current: string, src: string, fallbackSrc?: string): string | null {
  return current === src && fallbackSrc && fallbackSrc !== src ? fallbackSrc : null;
}

export function Image({ src, alt, fallbackSrc, placeholderSrc, ratio, fit = "cover", rounded = true, wrapperClassName = "", className = "", loading = "lazy", onLoad, onError, ...rest }: ImageProps) {
  const [current, setCurrent] = useState(src);
  const [status, setStatus] = useState<Status>("loading");
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setCurrent(src);
    setStatus("loading");
  }, [src]);

  // ハイドレーション前に読み込みが終わっていた場合（onLoad が呼ばれない）
  useEffect(() => {
    const img = ref.current;
    if (!img?.complete || status !== "loading") return;
    if (img.naturalWidth > 0) setStatus("loaded");
    else {
      const next = nextSource(current, src, fallbackSrc);
      if (next) setCurrent(next);
      else setStatus("error");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, status]);

  return (
    <span
      className={["relative block overflow-hidden bg-slate-100", rounded ? "rounded-lg" : "", wrapperClassName].join(" ")}
      style={ratio ? { aspectRatio: String(ratio) } : undefined}
      data-status={status}
    >
      {status === "loading" && placeholderSrc && <img src={placeholderSrc} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover blur-md" />}
      {status === "loading" && !placeholderSrc && <span aria-hidden className="absolute inset-0 animate-pulse bg-slate-200 motion-reduce:animate-none" />}
      {status === "error" ? (
        <span role="img" aria-label={alt || undefined} className="flex h-full min-h-24 w-full flex-col items-center justify-center gap-1 p-2 text-center text-xs text-slate-400">
          <span aria-hidden className="text-2xl">
            🖼
          </span>
          <span aria-hidden>{alt || "画像を表示できません"}</span>
        </span>
      ) : (
        <img
          ref={ref}
          src={current}
          alt={alt}
          loading={loading}
          decoding="async"
          onLoad={(e) => {
            setStatus("loaded");
            onLoad?.(e);
          }}
          onError={(e) => {
            const next = nextSource(current, src, fallbackSrc);
            if (next) setCurrent(next);
            else setStatus("error");
            onError?.(e);
          }}
          className={[
            "block h-full w-full transition-opacity duration-300 motion-reduce:transition-none",
            fit === "cover" ? "object-cover" : "object-contain",
            status === "loaded" ? "opacity-100" : "opacity-0",
            className,
          ].join(" ")}
          {...rest}
        />
      )}
    </span>
  );
}
