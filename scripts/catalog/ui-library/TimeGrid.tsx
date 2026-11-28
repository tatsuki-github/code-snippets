/**
 * TimeGrid — 予約枠の時刻をボタンで並べて 1 つ選ぶグリッド（TimeValue: 時刻の表示）
 *
 * 設計参考: Mantine TimeGrid, Mantine TimeValue
 * - 開始・終了・間隔（分）から枠を作る（timeRange）。終了時刻ちょうどの枠も含む
 * - disableTime（配列か関数）で埋まっている枠を押せなくする。allowDeselect で同じ枠を押すと解除
 * - radiogroup ＋ roving tabindex。←→↑↓ は列数を考えて移動し、無効な枠は飛ばす。Home／End で端へ
 * - TimeValue／formatTimeValue は "HH:MM(:SS)" を 24 時間か 12 時間（午前／午後）で表示する
 */

import { KeyboardEvent, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const pad = (n: number) => String(n).padStart(2, "0");

/** "HH:MM" または "HH:MM:SS" → 0 時からの秒。形式が違えば NaN */
export function timeToSeconds(t: string): number {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t.trim());
  if (!m) return NaN;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
}

/** 秒 → "HH:MM"（withSeconds で "HH:MM:SS"） */
export function secondsToTime(sec: number, withSeconds = false): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${pad(h)}:${pad(m)}${withSeconds ? `:${pad(s)}` : ""}`;
}

/** 開始〜終了を interval 分刻みで並べた時刻の一覧（終了ちょうども含む） */
export function timeRange(
  start: string,
  end: string,
  intervalMinutes: number,
): string[] {
  const a = timeToSeconds(start);
  const b = timeToSeconds(end);
  const step = intervalMinutes * 60;
  if (!Number.isFinite(a) || !Number.isFinite(b) || step <= 0) return [];
  const out: string[] = [];
  for (let t = a; t <= b; t += step) out.push(secondsToTime(t));
  return out;
}

export interface TimeValueFormat {
  format?: "24h" | "12h";
  withSeconds?: boolean;
  amPmLabels?: { am: string; pm: string };
}

/** "13:05" → 24h: "13:05" ／ 12h: "午後 1:05" */
export function formatTimeValue(
  t: string,
  {
    format = "24h",
    withSeconds = false,
    amPmLabels = { am: "午前", pm: "午後" },
  }: TimeValueFormat = {},
): string {
  const sec = timeToSeconds(t);
  if (!Number.isFinite(sec)) return t;
  const h = Math.floor(sec / 3600);
  const rest = secondsToTime(sec, withSeconds).slice(3);
  if (format === "24h") return `${pad(h)}:${rest}`;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h >= 12 ? amPmLabels.pm : amPmLabels.am} ${h12}:${rest}`;
}

/** 時刻の表示（<time> 要素） */
export function TimeValue({
  value,
  className,
  ...fmt
}: TimeValueFormat & { value: string; className?: string }) {
  return (
    <time dateTime={value} className={className}>
      {formatTimeValue(value, fmt)}
    </time>
  );
}

export interface TimeGridProps extends TimeValueFormat {
  "aria-label"?: string;
  startTime: string;
  endTime: string;
  /** 分 */
  interval: number;
  value: string | null;
  onChange: (time: string | null) => void;
  disableTime?: string[] | ((time: string) => boolean);
  allowDeselect?: boolean;
  columns?: number;
  className?: string;
}

export function TimeGrid({
  "aria-label": ariaLabel = "時刻を選択",
  startTime,
  endTime,
  interval,
  value,
  onChange,
  disableTime,
  allowDeselect = false,
  columns = 4,
  className,
  ...fmt
}: TimeGridProps) {
  const times = timeRange(startTime, endTime, interval);
  const isOff = (t: string) =>
    Array.isArray(disableTime)
      ? disableTime.includes(t)
      : Boolean(disableTime?.(t));
  const firstEnabled = times.findIndex((t) => !isOff(t));
  const selectedIndex = value ? times.indexOf(value) : -1;
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const active =
    focusIndex ??
    (selectedIndex >= 0 && !isOff(times[selectedIndex])
      ? selectedIndex
      : firstEnabled);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function focusAt(i: number) {
    setFocusIndex(i);
    refs.current[i]?.focus();
  }

  /** i から dir 方向に進んで最初の有効な枠 */
  function seek(i: number, dir: number) {
    for (let j = i + dir; j >= 0 && j < times.length; j += dir)
      if (!isOff(times[j])) return j;
    return -1;
  }

  function onKeyDown(e: KeyboardEvent, i: number) {
    let next = -1;
    if (e.key === "ArrowRight") next = seek(i, 1);
    else if (e.key === "ArrowLeft") next = seek(i, -1);
    else if (e.key === "ArrowDown") next = seek(i, columns);
    else if (e.key === "ArrowUp") next = seek(i, -columns);
    else if (e.key === "Home") next = seek(-1, 1);
    else if (e.key === "End") next = seek(times.length, -1);
    else return;
    e.preventDefault();
    if (next >= 0) focusAt(next);
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cx("grid gap-2", className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {times.map((t, i) => {
        const off = isOff(t);
        const selected = t === value;
        return (
          <button
            key={t}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={off}
            tabIndex={i === active ? 0 : -1}
            onKeyDown={(e) => onKeyDown(e, i)}
            onFocus={() => setFocusIndex(i)}
            onClick={() => onChange(selected && allowDeselect ? null : t)}
            className={cx(
              "rounded-md border px-2 py-1.5 text-sm tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 motion-reduce:transition-none",
              selected
                ? "border-blue-600 bg-blue-600 font-medium text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50",
              "disabled:cursor-not-allowed disabled:border-slate-100 disabled:bg-slate-50 disabled:text-slate-300 disabled:line-through",
            )}
          >
            <TimeValue value={t} {...fmt} />
          </button>
        );
      })}
    </div>
  );
}
