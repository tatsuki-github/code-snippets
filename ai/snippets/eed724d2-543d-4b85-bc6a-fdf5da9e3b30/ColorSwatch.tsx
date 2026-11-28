/**
 * ColorSwatch — 色見本の表示と、見本から 1 色を選ぶ ColorSwatchPicker
 *
 * 設計参考: Mantine ColorSwatch, Chakra UI Color Swatch, HeroUI ColorSwatchPicker
 * - 色の下にチェッカー柄を敷き、半透明・transparent の色でも透け具合が分かる
 * - label を渡すと role="img"＋aria-label、無ければ装飾として aria-hidden にする
 * - ColorSwatchPicker は radiogroup ＋ roving tabindex。←→↑↓・Home／End で移動し、選択中はチェックを重ねる
 * - チェックの色は背景の明るさ（相対輝度）から白／黒を選ぶ（readableOn）
 */

import {
  CSSProperties,
  KeyboardEvent,
  ReactNode,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const CHECKER: CSSProperties = {
  backgroundImage:
    "linear-gradient(45deg,#cbd5e1 25%,transparent 25%),linear-gradient(-45deg,#cbd5e1 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#cbd5e1 75%),linear-gradient(-45deg,transparent 75%,#cbd5e1 75%)",
  backgroundSize: "8px 8px",
  backgroundPosition: "0 0,0 4px,4px -4px,-4px 0",
  backgroundColor: "#fff",
};

/** 透明度を含む色か（rgba・hsla・#rgba・#rrggbbaa・transparent） */
export function hasAlpha(color: string): boolean {
  const c = color.trim().toLowerCase();
  if (c === "transparent") return true;
  if (/^#([0-9a-f]{4}|[0-9a-f]{8})$/.test(c)) return true;
  const m = /^(rgba?|hsla?)\((.*)\)$/.exec(c);
  if (!m) return false;
  const parts = m[2].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 4) return false;
  const a = parts[3].endsWith("%")
    ? parseFloat(parts[3]) / 100
    : parseFloat(parts[3]);
  return a < 1;
}

/** "#rgb" / "#rrggbb" の相対輝度（0〜1）。読めなければ null */
export function luminance(hex: string): number | null {
  let s = hex.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3,4}$/i.test(s)) s = [...s].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(s)) return null;
  const ch = [0, 2, 4].map((i) => {
    const v = parseInt(s.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** 背景色の上で読みやすい文字色 */
export function readableOn(color: string): "#000000" | "#ffffff" {
  const l = luminance(color);
  if (l === null) return hasAlpha(color) ? "#000000" : "#ffffff";
  return l > 0.4 ? "#000000" : "#ffffff";
}

export interface ColorSwatchProps {
  color: string;
  size?: number;
  radius?: "none" | "sm" | "md" | "full";
  /** 読み上げる名前（無ければ装飾扱い） */
  label?: string;
  withShadow?: boolean;
  children?: ReactNode;
  className?: string;
}

const RADIUS = {
  none: "rounded-none",
  sm: "rounded",
  md: "rounded-md",
  full: "rounded-full",
} as const;

export function ColorSwatch({
  color,
  size = 28,
  radius = "full",
  label,
  withShadow = true,
  children,
  className,
}: ColorSwatchProps) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-alpha={hasAlpha(color) || undefined}
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden",
        RADIUS[radius],
        className,
      )}
      style={{ width: size, height: size, ...CHECKER }}
    >
      <span
        className="absolute inset-0"
        style={{
          backgroundColor: color,
          boxShadow: withShadow ? "inset 0 0 0 1px rgba(0,0,0,.12)" : undefined,
        }}
      />
      {children && <span className="relative">{children}</span>}
    </span>
  );
}

export interface SwatchOption {
  value: string;
  label: string;
}

export interface ColorSwatchPickerProps {
  "aria-label"?: string;
  options: (SwatchOption | string)[];
  value: string | null;
  onChange: (color: string) => void;
  size?: number;
  radius?: ColorSwatchProps["radius"];
  /** 1 行に並べる数（↑↓ の移動に使う。省略時は折り返しなしとして扱う） */
  columns?: number;
  disabled?: boolean;
  className?: string;
}

export function ColorSwatchPicker({
  "aria-label": ariaLabel = "色",
  options,
  value,
  onChange,
  size = 32,
  radius = "full",
  columns,
  disabled,
  className,
}: ColorSwatchPickerProps) {
  const opts = options.map((o) =>
    typeof o === "string" ? { value: o, label: o } : o,
  );
  const selectedIndex = opts.findIndex(
    (o) => o.value.toLowerCase() === value?.toLowerCase(),
  );
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const active = focusIndex ?? Math.max(0, selectedIndex);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: KeyboardEvent, i: number) {
    const row = columns ?? opts.length;
    const map: Record<string, number> = {
      ArrowRight: (i + 1) % opts.length,
      ArrowLeft: (i - 1 + opts.length) % opts.length,
      ArrowDown: Math.min(opts.length - 1, i + row),
      ArrowUp: Math.max(0, i - row),
      Home: 0,
      End: opts.length - 1,
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    const next = map[e.key];
    setFocusIndex(next);
    refs.current[next]?.focus();
    // radio の慣習どおり、矢印キーで動いたら選択も移す
    if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End")
      onChange(opts[next].value);
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className={cx("flex flex-wrap gap-2", className)}
      style={
        columns
          ? {
              display: "grid",
              gridTemplateColumns: `repeat(${columns}, ${size}px)`,
            }
          : undefined
      }
    >
      {opts.map((o, i) => {
        const selected = i === selectedIndex;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o.label}
            title={o.label}
            disabled={disabled}
            tabIndex={i === active ? 0 : -1}
            onKeyDown={(e) => onKeyDown(e, i)}
            onFocus={() => setFocusIndex(i)}
            onClick={() => onChange(o.value)}
            className={cx(
              "rounded-full outline-none ring-offset-2 transition-transform focus-visible:ring-2 focus-visible:ring-blue-500 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50",
              !disabled && "hover:scale-110",
              radius !== "full" && "rounded-md",
            )}
          >
            <ColorSwatch color={o.value} size={size} radius={radius}>
              {selected && (
                <svg
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  className="size-4"
                  fill="none"
                  stroke={readableOn(o.value)}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3.5 8.5l3 3 6-7" />
                </svg>
              )}
            </ColorSwatch>
          </button>
        );
      })}
    </div>
  );
}
