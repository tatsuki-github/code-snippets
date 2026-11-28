/**
 * FormatNumber — 数値を通貨・パーセント・短縮表記（1.2万）で表示し、FormatByte でデータ量（KB／MiB）を表示する
 *
 * 設計参考: Mantine NumberFormatter, Chakra UI Format Number, Chakra UI Format Byte
 * - 書式は Intl.NumberFormat に任せる（ロケール既定 ja-JP）。style・currency・notation・小数桁・符号表示を渡せる
 * - formatBytes は 10 進（1 KB = 1000 B）と 2 進（1 KiB = 1024 B）を選べ、単位は short（KB）か long（キロバイト）
 * - 表示は <data value="元の数値"> で包み、機械可読な値も残す。NaN・Infinity は fallback を出す
 * - prefix／suffix で「約」「件」などを前後に付けられる（読み上げにも含まれる）
 */

import { ReactNode } from "react";

export interface NumberFormatOptions {
  locale?: string;
  style?: "decimal" | "currency" | "percent" | "unit";
  currency?: string;
  unit?: string;
  notation?: "standard" | "compact" | "scientific" | "engineering";
  compactDisplay?: "short" | "long";
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  signDisplay?: "auto" | "always" | "exceptZero" | "never";
  useGrouping?: boolean;
}

/** Intl.NumberFormat の薄い包み。値が数値でなければ fallback */
export function formatNumber(
  value: number,
  { locale = "ja-JP", ...opts }: NumberFormatOptions = {},
  fallback = "—",
): string {
  if (!Number.isFinite(value)) return fallback;
  return new Intl.NumberFormat(locale, opts as Intl.NumberFormatOptions).format(
    value,
  );
}

const DECIMAL_UNITS = ["B", "KB", "MB", "GB", "TB", "PB", "EB"];
const BINARY_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"];
const DECIMAL_LONG = [
  "バイト",
  "キロバイト",
  "メガバイト",
  "ギガバイト",
  "テラバイト",
  "ペタバイト",
  "エクサバイト",
];
const BINARY_LONG = [
  "バイト",
  "キビバイト",
  "メビバイト",
  "ギビバイト",
  "テビバイト",
  "ペビバイト",
  "エクスビバイト",
];

export interface ByteFormatOptions {
  locale?: string;
  /** decimal = 1000 ごと（KB）、binary = 1024 ごと（KiB） */
  standard?: "decimal" | "binary";
  unitDisplay?: "short" | "long";
  maximumFractionDigits?: number;
}

/** バイト数 → 「1.5 MB」「1.5 MiB」「1.5 メガバイト」 */
export function formatBytes(
  bytes: number,
  {
    locale = "ja-JP",
    standard = "decimal",
    unitDisplay = "short",
    maximumFractionDigits = 1,
  }: ByteFormatOptions = {},
  fallback = "—",
): string {
  if (!Number.isFinite(bytes)) return fallback;
  const base = standard === "binary" ? 1024 : 1000;
  const units =
    standard === "binary"
      ? unitDisplay === "long"
        ? BINARY_LONG
        : BINARY_UNITS
      : unitDisplay === "long"
        ? DECIMAL_LONG
        : DECIMAL_UNITS;
  const abs = Math.abs(bytes);
  let i =
    abs < base
      ? 0
      : Math.min(units.length - 1, Math.floor(Math.log(abs) / Math.log(base)));
  let n = bytes / base ** i;
  // 丸めで 1000 KB のようになったら次の単位へ
  const rounded = Number(n.toFixed(maximumFractionDigits));
  if (Math.abs(rounded) >= base && i < units.length - 1) {
    i++;
    n = bytes / base ** i;
  }
  const num = new Intl.NumberFormat(locale, {
    maximumFractionDigits: i === 0 ? 0 : maximumFractionDigits,
  }).format(n);
  return unitDisplay === "long" ? `${num}${units[i]}` : `${num} ${units[i]}`;
}

export interface FormatNumberProps extends NumberFormatOptions {
  value: number;
  prefix?: ReactNode;
  suffix?: ReactNode;
  fallback?: string;
  className?: string;
}

export function FormatNumber({
  value,
  prefix,
  suffix,
  fallback = "—",
  className,
  ...opts
}: FormatNumberProps) {
  return (
    <data
      value={Number.isFinite(value) ? String(value) : ""}
      className={["tabular-nums", className].filter(Boolean).join(" ")}
    >
      {prefix}
      {formatNumber(value, opts, fallback)}
      {suffix}
    </data>
  );
}

export interface FormatByteProps extends ByteFormatOptions {
  value: number;
  fallback?: string;
  className?: string;
}

export function FormatByte({
  value,
  fallback = "—",
  className,
  ...opts
}: FormatByteProps) {
  return (
    <data
      value={Number.isFinite(value) ? String(value) : ""}
      className={["tabular-nums", className].filter(Boolean).join(" ")}
    >
      {formatBytes(value, opts, fallback)}
    </data>
  );
}
