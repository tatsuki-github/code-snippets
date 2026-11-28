/**
 * GooeyInput — 検索アイコンを押すと、粘り気のある動きで入力欄へ伸びる検索ボックス
 *
 * 設計参考: Aceternity Gooey Input
 * - 背景の「玉」と「帯」に SVG の gooey フィルター（ぼかし→アルファを強く締める）をかけて溶け合って見せる
 * - 文字とアイコンはフィルターの外に重ねるのでにじまない。行列の値は純粋関数 gooeyMatrix で作る
 * - ボタンは aria-expanded / aria-controls。開くと入力欄にフォーカスし、Esc か空のままフォーカスが外れると閉じる
 * - Enter で onSubmit(値)。prefers-reduced-motion では伸び縮みを付けずに切り替える
 */

import { FormEvent, useEffect, useId, useRef, useState } from "react";

/** gooey 用の feColorMatrix の values（アルファを strength 倍して offset を引く） */
export function gooeyMatrix(strength = 20, offset = 9): string {
  return `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${strength} -${offset}`;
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

interface GooeyInputProps {
  placeholder?: string;
  /** ボタンと入力欄の読み上げ名 */
  label?: string;
  onSubmit?: (value: string) => void;
  onChange?: (value: string) => void;
  /** 開いたときの幅(px) */
  width?: number;
  defaultOpen?: boolean;
  className?: string;
}

export function GooeyInput({
  placeholder = "キーワードを入力",
  label = "検索",
  onSubmit,
  onChange,
  width = 260,
  defaultOpen = false,
  className = "",
}: GooeyInputProps) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(defaultOpen);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const rawId = useId();
  const filterId = `gooey-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const inputId = `${filterId}-input`;
  const H = 44;

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) onSubmit?.(value.trim());
  };
  const ease = reduced ? undefined : "cubic-bezier(.5,1.6,.4,.9)";
  const tr = (p: string, ms: number) =>
    reduced ? undefined : `${p} ${ms}ms ${ease}`;

  return (
    <form
      role="search"
      aria-label={label}
      onSubmit={submit}
      className={["relative inline-block", className].join(" ")}
      style={{ width: width + H, height: H }}
    >
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <defs>
          <filter id={filterId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values={gooeyMatrix()}
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>
      {/* 溶け合う背景（装飾） */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ filter: reduced ? undefined : `url(#${filterId})` }}
      >
        <div
          className="absolute left-0 top-0 rounded-full bg-slate-900"
          style={{ width: H, height: H }}
        />
        <div
          className="absolute top-0 rounded-full bg-slate-900"
          style={{
            left: open ? H + 6 : H / 2,
            height: H,
            width: open ? width - 6 : 0,
            transition:
              [tr("width", 520), tr("left", 520)].filter(Boolean).join(", ") ||
              undefined,
          }}
        />
      </div>
      <button
        ref={btnRef}
        type="button"
        aria-label={open ? `${label}を閉じる` : `${label}を開く`}
        aria-expanded={open}
        aria-controls={inputId}
        onClick={() => setOpen((o) => !o)}
        className="absolute left-0 top-0 z-10 flex items-center justify-center rounded-full text-white outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2"
        style={{ width: H, height: H }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />
          )}
        </svg>
      </button>
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        value={value}
        placeholder={placeholder}
        hidden={!open}
        onChange={(e) => {
          setValue(e.target.value);
          onChange?.(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            btnRef.current?.focus();
          }
        }}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          if (!value && !(next && e.currentTarget.form?.contains(next)))
            setOpen(false);
        }}
        className="absolute top-0 z-10 bg-transparent px-4 text-sm text-white placeholder:text-slate-400 focus:outline-none"
        style={{
          left: H + 6,
          height: H,
          width: width - 6,
          animation:
            reduced || !open
              ? undefined
              : "gooey-text 300ms ease-out 200ms both",
        }}
      />
      <style>{`@keyframes gooey-text{from{opacity:0}to{opacity:1}}`}</style>
    </form>
  );
}
