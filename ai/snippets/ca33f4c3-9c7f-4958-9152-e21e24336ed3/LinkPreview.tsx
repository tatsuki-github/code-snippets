/**
 * LinkPreview — リンクにホバー・フォーカスすると、渡した画像・タイトル・説明のプレビューカードを出す
 *
 * 設計参考: Aceternity Link Preview
 * - 外部のページは取得しない。preview に画像（URL か data URI）・タイトル・説明を渡して表示する
 * - 表示用のドメインは純粋関数 previewHost で取り出す（www. を省く。URL として読めなければそのまま）
 * - ホバーは少し待ってから開き（openDelay）、離れても少し残す（カードへ移る間に消えない）。フォーカスでも開き Esc で閉じる
 * - リンクとカードは aria-describedby で結ぶ（role="tooltip"）。登場の拡大は reduced-motion で止める
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

export interface LinkPreviewData {
  title: string;
  description?: string;
  image?: string;
  imageAlt?: string;
}

/** 表示用のホスト名 */
export function previewHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

interface LinkPreviewProps {
  href: string;
  children: ReactNode;
  preview: LinkPreviewData;
  placement?: "top" | "bottom";
  openDelay?: number;
  closeDelay?: number;
  /** 新しいタブで開く */
  external?: boolean;
  className?: string;
}

export function LinkPreview({
  href,
  children,
  preview,
  placement = "top",
  openDelay = 200,
  closeDelay = 120,
  external = /^https?:\/\//.test(href),
  className = "",
}: LinkPreviewProps) {
  const reduced = useReducedMotion();
  const id = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cardRef = useRef<HTMLSpanElement>(null);

  // 登場の動き（Web Animations API があるときだけ）
  useEffect(() => {
    const el = cardRef.current;
    if (!open || reduced || !el || typeof el.animate !== "function") return;
    const a = el.animate(
      [
        { opacity: 0, transform: "translate(-50%, 6px) scale(0.92)" },
        { opacity: 1, transform: "translate(-50%, 0) scale(1)" },
      ],
      { duration: 180, easing: "cubic-bezier(.3,1.4,.5,1)" },
    );
    return () => a.cancel();
  }, [open, reduced]);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const later = (v: boolean, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(v), ms);
  };

  return (
    <span
      className="relative inline-block"
      onMouseEnter={() => later(true, openDelay)}
      onMouseLeave={() => later(false, closeDelay)}
    >
      <a
        href={href}
        aria-describedby={open ? id : undefined}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        onFocus={() => {
          clearTimeout(timer.current);
          setOpen(true);
        }}
        onBlur={() => later(false, 0)}
        className={[
          "font-semibold text-sky-700 underline decoration-sky-300 underline-offset-4 hover:decoration-sky-600",
          className,
        ].join(" ")}
      >
        {children}
        {external && <span className="sr-only">（新しいタブで開きます）</span>}
      </a>
      {open && (
        <span
          id={id}
          role="tooltip"
          className={[
            "absolute left-1/2 z-50 block w-64 -translate-x-1/2 overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-2xl",
            placement === "top" ? "bottom-full mb-2" : "top-full mt-2",
          ].join(" ")}
          ref={cardRef}
          style={{
            transformOrigin:
              placement === "top" ? "bottom center" : "top center",
          }}
        >
          {preview.image && (
            <img
              src={preview.image}
              alt={preview.imageAlt ?? ""}
              className="block aspect-[1.91/1] w-full bg-slate-100 object-cover"
            />
          )}
          <span className="block p-3">
            <span className="block text-xs text-slate-500">
              {previewHost(href)}
            </span>
            <span className="mt-0.5 block text-sm font-semibold text-slate-900">
              {preview.title}
            </span>
            {preview.description && (
              <span className="mt-1 line-clamp-2 block text-xs text-slate-600">
                {preview.description}
              </span>
            )}
          </span>
        </span>
      )}
    </span>
  );
}
