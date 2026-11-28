/**
 * EvervaultCard — ホバーすると、カーソルの周りに暗号のような文字列が浮かび上がるカード
 *
 * 設計参考: Aceternity UI Evervault Card
 * - 背景の文字列は純粋関数 randomCipher（乱数関数を差し替え可能）で作り、カーソルの周りだけ radial-gradient のマスクで見せる
 * - 文字列の作り直しは requestAnimationFrame で 1 フレーム 1 回に間引く。prefers-reduced-motion では作り直さない
 * - 文字列は aria-hidden（読み上げない）。見出し・本文は通常の要素として上に重ねる
 * - 中にキーボードフォーカスが入ったら中央に文字列を出し、ホバーと同じ変化が分かるようにする
 * - SSR では空の文字列で描画し、マウント後に生成する（ハイドレーションの不一致を避ける）
 */

import {
  CSSProperties,
  HTMLAttributes,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export const CIPHER_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** 長さ length の暗号風の文字列。rand は 0 以上 1 未満を返す関数（テストでは固定値を渡す） */
export function randomCipher(
  length: number,
  rand: () => number = Math.random,
  chars = CIPHER_CHARS,
): string {
  let s = "";
  const n = Math.max(0, Math.floor(length));
  for (let i = 0; i < n; i++)
    s += chars.charAt(
      Math.min(chars.length - 1, Math.floor(rand() * chars.length)),
    );
  return s;
}

export interface EvervaultCardProps extends HTMLAttributes<HTMLDivElement> {
  /** 中央に大きく出す文字（ロゴ・見出し） */
  text?: ReactNode;
  /** 背景に敷く文字数 */
  length?: number;
  /** カーソルの周りの見える範囲（px） */
  radius?: number;
  children?: ReactNode;
}

export function EvervaultCard({
  text,
  length = 1500,
  radius = 160,
  className,
  style,
  children,
  onPointerMove,
  onPointerEnter,
  onFocus,
  onBlur,
  onPointerLeave,
  ...rest
}: EvervaultCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [cipher, setCipher] = useState("");
  const [active, setActive] = useState(false);
  const raf = useRef(0);
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    setCipher(randomCipher(length));
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [length]);

  const regenerate = () => {
    if (
      reduced.current ||
      raf.current ||
      typeof requestAnimationFrame === "undefined"
    )
      return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      setCipher(randomCipher(length));
    });
  };
  const setPos = (x: string, y: string) => {
    ref.current?.style.setProperty("--ev-x", x);
    ref.current?.style.setProperty("--ev-y", y);
  };

  return (
    <div
      ref={ref}
      data-active={active ? "true" : "false"}
      className={cx(
        "relative flex aspect-square w-72 items-center justify-center overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 text-white",
        className,
      )}
      style={
        {
          ["--ev-x" as string]: "50%",
          ["--ev-y" as string]: "50%",
          ...style,
        } as CSSProperties
      }
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        setActive(true);
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        const r = e.currentTarget.getBoundingClientRect();
        setPos(`${e.clientX - r.left}px`, `${e.clientY - r.top}px`);
        setActive(true);
        regenerate();
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        setActive(false);
      }}
      onFocus={(e) => {
        onFocus?.(e);
        setPos("50%", "50%");
        setActive(true);
      }}
      onBlur={(e) => {
        onBlur?.(e);
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setActive(false);
      }}
      {...rest}
    >
      <div
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none",
          active ? "opacity-100" : "opacity-0",
        )}
        style={{
          WebkitMaskImage: `radial-gradient(${radius}px circle at var(--ev-x) var(--ev-y), #000 20%, transparent)`,
          maskImage: `radial-gradient(${radius}px circle at var(--ev-x) var(--ev-y), #000 20%, transparent)`,
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500 to-sky-600 opacity-80" />
        <p className="absolute inset-0 break-all font-mono text-[11px] font-bold leading-4 text-white/80">
          {cipher}
        </p>
      </div>
      <div className="relative z-10 flex flex-col items-center gap-3 p-6 text-center">
        {text != null && (
          <span className="flex h-28 w-28 items-center justify-center rounded-full bg-slate-950/90 text-3xl font-bold shadow-[0_0_30px_rgba(0,0,0,.6)]">
            {text}
          </span>
        )}
        {children}
      </div>
    </div>
  );
}
