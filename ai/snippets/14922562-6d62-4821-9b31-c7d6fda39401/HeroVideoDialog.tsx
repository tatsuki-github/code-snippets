/**
 * HeroVideoDialog — サムネイルと再生ボタン。押すと動画をダイアログで再生する（製品紹介動画など）
 *
 * 設計参考: Magic UI Hero Video Dialog
 * - 動画は iframe（埋め込み URL）か video（ファイル）。開くまで読み込まない（サムネイルだけ先に出す）
 * - ダイアログは createPortal で body 直下に出し、role="dialog" + aria-modal。Esc・背景クリック・閉じるボタンで閉じる
 * - 開いたら閉じるボタンへフォーカスし、Tab はダイアログ内で循環（nextFocusIndex）、閉じたら再生ボタンへ戻す
 * - 開いている間は body のスクロールを止める。ズーム登場の演出は reduced-motion で止める
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Tab / Shift+Tab で次にフォーカスする要素の番号（端で反対側へ回る） */
export function nextFocusIndex(
  current: number,
  count: number,
  backwards: boolean,
): number {
  if (count <= 0) return -1;
  if (current < 0) return backwards ? count - 1 : 0;
  return backwards ? (current - 1 + count) % count : (current + 1) % count;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), iframe, video[controls], input, select, textarea, [tabindex]:not([tabindex="-1"])';

interface HeroVideoDialogProps {
  /** 動画のタイトル（再生ボタンとダイアログの名前に使う） */
  title: string;
  src: string;
  kind?: "iframe" | "video";
  /** サムネイル（画像 URL か任意の要素） */
  thumbnail: ReactNode | string;
  thumbnailAlt?: string;
  className?: string;
}

export function HeroVideoDialog({
  title,
  src,
  kind = "iframe",
  thumbnail,
  thumbnailAlt = "",
  className = "",
}: HeroVideoDialogProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === "Tab" && dialogRef.current) {
        const els = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
        );
        const idx = els.indexOf(document.activeElement as HTMLElement);
        const next = nextFocusIndex(idx, els.length, e.shiftKey);
        if (next >= 0) {
          e.preventDefault();
          els[next].focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const trigger = triggerRef.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      trigger?.focus();
    };
  }, [open]);

  const thumb =
    typeof thumbnail === "string" ? (
      <img
        src={thumbnail}
        alt={thumbnailAlt}
        className="h-full w-full object-cover transition duration-300 group-hover:brightness-90 motion-reduce:transition-none"
      />
    ) : (
      thumbnail
    );

  return (
    <div className={["relative", className].join(" ")}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-label={`動画を再生: ${title}`}
        onClick={() => setOpen(true)}
        className="group relative block w-full overflow-hidden rounded-2xl border border-slate-200 shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400"
      >
        <span className="block aspect-video w-full">{thumb}</span>
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center"
        >
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/30 backdrop-blur-md transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-b from-sky-500 to-indigo-600 text-white shadow-lg">
              <svg
                viewBox="0 0 24 24"
                className="ml-1 h-6 w-6"
                fill="currentColor"
              >
                <path d="M7 5v14l12-7z" />
              </svg>
            </span>
          </span>
        </span>
      </button>
      {mounted &&
        open &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
          >
            <style>{`@keyframes hvd-zoom{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){.hvd-panel{animation:none!important}}`}</style>
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="hvd-panel relative w-full max-w-4xl"
              style={{ animation: "hvd-zoom 220ms ease-out" }}
            >
              <h2 id={titleId} className="sr-only">
                {title}
              </h2>
              <button
                ref={closeRef}
                type="button"
                aria-label="動画を閉じる"
                onClick={() => setOpen(false)}
                className="absolute -top-12 right-0 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl">
                {kind === "iframe" ? (
                  <iframe
                    src={src}
                    title={title}
                    className="h-full w-full"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                ) : (
                  <video
                    src={src}
                    controls
                    autoPlay
                    playsInline
                    className="h-full w-full"
                    aria-label={title}
                  />
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
