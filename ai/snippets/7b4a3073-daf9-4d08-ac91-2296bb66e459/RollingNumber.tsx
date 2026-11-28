/**
 * RollingNumber — 桁ごとに数字が縦に回って切り替わる表示（オドメーター・残高・カウンター）
 *
 * 設計参考: Mantine RollingNumber, Magic UI Number Ticker
 * - Intl.NumberFormat で 3 桁区切り・小数・通貨記号を付け、数字の桁だけを 0〜9 の縦列にして translateY で回す
 * - 桁は右から数えた位置で key を付けるので、桁数が増減しても下の桁の列はそのまま動く
 * - 読み上げは整形後の文字列を 1 回だけ（見た目の列は aria-hidden）。live を付けると変化を polite で伝える
 * - prefers-reduced-motion: reduce ではトランジションを止めて即座に切り替える（CSS と matchMedia の両方）
 */

import { CSSProperties, useEffect, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface DigitSlot {
  char: string;
  digit: number | null;
  /** 右からの位置で決める安定した key */
  key: string;
}

/** 整形後の文字列 → 桁の並び（数字は digit、記号は null） */
export function toDigitSlots(text: string): DigitSlot[] {
  const chars = [...text];
  let digitPos = 0;
  let otherPos = 0;
  const slots: DigitSlot[] = [];
  for (let i = chars.length - 1; i >= 0; i--) {
    const c = chars[i];
    const isDigit = /[0-9]/.test(c);
    slots.unshift({
      char: c,
      digit: isDigit ? Number(c) : null,
      key: isDigit ? `d${digitPos++}` : `s${otherPos++}-${c}`,
    });
  }
  return slots;
}

/** 表示用の文字列（Intl.NumberFormat） */
export const formatRolling = (
  value: number,
  locale = "ja-JP",
  options?: Intl.NumberFormatOptions,
) => new Intl.NumberFormat(locale, options).format(value);

export interface RollingNumberProps {
  value: number;
  locale?: string;
  formatOptions?: Intl.NumberFormatOptions;
  /** ミリ秒 */
  duration?: number;
  /** 変化を読み上げる */
  live?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function RollingNumber({
  value,
  locale = "ja-JP",
  formatOptions,
  duration = 600,
  live = false,
  className,
  style,
}: RollingNumberProps) {
  const text = formatRolling(value, locale, formatOptions);
  const slots = toDigitSlots(text);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);

  const transition = reduced
    ? "none"
    : `transform ${duration}ms cubic-bezier(.2,.7,.2,1)`;

  return (
    <span
      className={cx("relative inline-flex tabular-nums", className)}
      style={style}
    >
      <style>{`@media (prefers-reduced-motion: reduce){[data-rolling-col]{transition:none!important}}`}</style>
      <span
        className="sr-only"
        aria-live={live ? "polite" : undefined}
        aria-atomic={live ? true : undefined}
      >
        {text}
      </span>
      <span aria-hidden="true" className="inline-flex">
        {slots.map((s) =>
          s.digit === null ? (
            <span
              key={s.key}
              className="inline-block"
              style={{ height: "1.2em", lineHeight: "1.2em" }}
            >
              {s.char}
            </span>
          ) : (
            <span
              key={s.key}
              className="relative inline-block overflow-hidden"
              style={{ height: "1.2em", lineHeight: "1.2em" }}
            >
              <span className="invisible">0</span>
              <span
                data-rolling-col=""
                className="absolute left-0 top-0 flex flex-col"
                style={{
                  // 0.1 刻みの小数誤差を避けるため整数で掛けてから割る
                  transform: `translateY(${(-s.digit * 12) / 10}em)`,
                  transition,
                }}
              >
                {Array.from({ length: 10 }, (_, n) => (
                  <span key={n} style={{ height: "1.2em" }}>
                    {n}
                  </span>
                ))}
              </span>
            </span>
          ),
        )}
      </span>
    </span>
  );
}
