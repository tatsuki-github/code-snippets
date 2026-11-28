/**
 * DateField — 年／月／日（時／分／秒）を区切りごとに打ち込む日付・時刻の入力欄
 *
 * 設計参考: HeroUI DateField, HeroUI TimeField, Mantine DateInput, Mantine TimeInput
 * - 区切り（セグメント）ごとに role="spinbutton"。↑↓ で増減（端で一周）、←→ で隣の区切りへ移る
 * - 数字を打つと桁が埋まった時点（またはそれ以上の桁があり得ないとき）に次の区切りへ自動で進む
 * - Backspace で区切りを空にし、空なら前の区切りへ戻る。「/」「:」「-」「.」でも次へ進む
 * - DateField は min／max の外の日付を onChange で渡さず aria-invalid にする。月を変えると日を月末に丸める
 * - TimeField は 24 時間／12 時間（午前・午後の区切り付き）。値は常に "HH:MM" か "HH:MM:SS"（24 時間）
 */

import {
  KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/* ---------------------------------------------------------------- 純粋関数 */

/** その月の日数（month は 1〜12） */
export const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** 0〜99 年も正しく扱う日付の生成（new Date(5, 0, 1) は 1905 年になるため） */
export function makeDate(year: number, month: number, day: number): Date {
  const d = new Date(2000, 0, 1);
  d.setFullYear(year, month - 1, day);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** 範囲 [min, max] で一周する増減 */
export function stepSegment(
  value: number | undefined,
  delta: number,
  min: number,
  max: number,
  initial = min,
): number {
  if (value === undefined) return initial;
  const span = max - min + 1;
  return ((((value - min + delta) % span) + span) % span) + min;
}

/** 数字を 1 つ打ったときの区切りの値。done なら次の区切りへ進む */
export function typeDigit(
  buffer: string,
  digit: string,
  min: number,
  max: number,
  digits: number,
): { value: number | undefined; buffer: string; done: boolean } {
  let next = buffer + digit;
  if (next.length > digits || Number(next) > max) next = digit;
  const n = Number(next);
  const done = next.length >= digits || n * 10 > max;
  if (done && n < min) return { value: min, buffer: "", done };
  return { value: n < min ? undefined : n, buffer: done ? "" : next, done };
}

/** 日付を [min, max] に収める（時刻は落とす） */
export function clampDate(date: Date, min?: Date, max?: Date): Date {
  const d = makeDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
  if (min && d < startOf(min)) return startOf(min);
  if (max && d > startOf(max)) return startOf(max);
  return d;
}
const startOf = (d: Date) =>
  makeDate(d.getFullYear(), d.getMonth() + 1, d.getDate());

/** 範囲内か（日単位） */
export const isDateInRange = (date: Date, min?: Date, max?: Date) =>
  !(min && startOf(date) < startOf(min)) &&
  !(max && startOf(date) > startOf(max));

/** 24 時間の時 → 12 時間表記（0 時 = 午前 12 時） */
export const to12Hour = (h: number) => ({
  hour: h % 12 === 0 ? 12 : h % 12,
  pm: h >= 12,
});
/** 12 時間表記 → 24 時間の時 */
export const from12Hour = (hour: number, pm: boolean) =>
  (hour % 12) + (pm ? 12 : 0);

const pad = (n: number, len = 2) => String(n).padStart(len, "0");

/** "9:5" "09:05:30" を {h, m, s} に。形式が違えば null */
export function parseTimeString(
  text: string | null | undefined,
): { h: number; m: number; s: number } | null {
  const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec((text ?? "").trim());
  if (!m) return null;
  const [h, mi, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (h > 23 || mi > 59 || s > 59) return null;
  return { h, m: mi, s };
}

/** {h, m, s} → "HH:MM" または "HH:MM:SS" */
export const formatTimeString = (
  h: number,
  m: number,
  s = 0,
  withSeconds = false,
) => `${pad(h)}:${pad(m)}${withSeconds ? `:${pad(s)}` : ""}`;

/* ---------------------------------------------------------- 区切りの共通部 */

interface SegmentSpec {
  key: string;
  label: string;
  min: number;
  max: number;
  digits: number;
  placeholder: string;
  value: number | undefined;
  initial?: number;
  /** 表示用の文字（午前／午後など） */
  text?: (v: number) => string;
  /** 文字キーで値を決める（a → 午前 など） */
  letters?: Record<string, number>;
  valueText?: (v: number) => string;
}

interface SegmentsProps {
  segments: SegmentSpec[];
  separators: string[];
  onSegment: (key: string, value: number | undefined) => void;
  disabled?: boolean;
  readOnly?: boolean;
  invalid?: boolean;
  labelId?: string;
  describedBy?: string;
  onBlurAll?: () => void;
}

const SEPARATOR_KEYS = ["/", ":", "-", ".", " "];

function Segments({
  segments,
  separators,
  onSegment,
  disabled,
  readOnly,
  invalid,
  labelId,
  describedBy,
  onBlurAll,
}: SegmentsProps) {
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const [buffer, setBuffer] = useState<{ key: string; text: string } | null>(
    null,
  );
  const groupRef = useRef<HTMLDivElement>(null);

  const focusAt = (i: number) => refs.current[i]?.focus();

  function onKeyDown(e: KeyboardEvent<HTMLSpanElement>, i: number) {
    const seg = segments[i];
    const big = e.shiftKey ? 10 : 1;
    if (e.key === "ArrowLeft") return (e.preventDefault(), focusAt(i - 1));
    if (e.key === "ArrowRight") return (e.preventDefault(), focusAt(i + 1));
    if (e.key === "Tab") return;
    if (disabled || readOnly) return;
    const set = (v: number | undefined) => onSegment(seg.key, v);
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setBuffer(null);
      const delta = (e.key === "ArrowUp" ? 1 : -1) * (seg.letters ? 1 : big);
      set(stepSegment(seg.value, delta, seg.min, seg.max, seg.initial));
      return;
    }
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      setBuffer(null);
      const delta = e.key === "PageUp" ? 10 : -10;
      set(stepSegment(seg.value, delta, seg.min, seg.max, seg.initial));
      return;
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setBuffer(null);
      set(e.key === "Home" ? seg.min : seg.max);
      return;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      const buf = buffer?.key === seg.key ? buffer.text : "";
      if (buf.length > 1) {
        const next = buf.slice(0, -1);
        setBuffer({ key: seg.key, text: next });
        set(Number(next) >= seg.min ? Number(next) : undefined);
      } else if (seg.value !== undefined || buf) {
        setBuffer(null);
        set(undefined);
      } else if (e.key === "Backspace") focusAt(i - 1);
      return;
    }
    if (SEPARATOR_KEYS.includes(e.key) || separators.includes(e.key)) {
      e.preventDefault();
      setBuffer(null);
      focusAt(i + 1);
      return;
    }
    const letter = seg.letters?.[e.key.toLowerCase()];
    if (letter !== undefined) {
      e.preventDefault();
      set(letter);
      focusAt(i + 1);
      return;
    }
    if (/^[0-9]$/.test(e.key) && !seg.letters) {
      e.preventDefault();
      const buf = buffer?.key === seg.key ? buffer.text : "";
      const r = typeDigit(buf, e.key, seg.min, seg.max, seg.digits);
      setBuffer(r.done ? null : { key: seg.key, text: r.buffer });
      set(r.value);
      if (r.done) focusAt(i + 1);
    }
  }

  return (
    <div
      ref={groupRef}
      role="group"
      aria-labelledby={labelId}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      aria-disabled={disabled || undefined}
      onBlur={(e) => {
        if (!groupRef.current?.contains(e.relatedTarget as Node | null)) {
          setBuffer(null);
          onBlurAll?.();
        }
      }}
      className={cx(
        "inline-flex items-center rounded-md border bg-white px-2.5 py-1.5 text-sm tabular-nums shadow-sm",
        invalid
          ? "border-red-500"
          : "border-slate-300 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/30",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      {segments.map((seg, i) => {
        const buf = buffer?.key === seg.key ? buffer.text : "";
        const shown = buf
          ? buf
          : seg.value === undefined
            ? seg.placeholder
            : seg.text
              ? seg.text(seg.value)
              : pad(seg.value, seg.digits);
        return (
          <span key={seg.key} className="inline-flex items-center">
            <span
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="spinbutton"
              tabIndex={disabled ? -1 : 0}
              aria-label={seg.label}
              aria-valuemin={seg.min}
              aria-valuemax={seg.max}
              aria-valuenow={seg.value}
              aria-valuetext={
                seg.value === undefined
                  ? "未入力"
                  : seg.valueText
                    ? seg.valueText(seg.value)
                    : `${seg.value}${seg.label}`
              }
              aria-readonly={readOnly || undefined}
              inputMode={seg.letters ? undefined : "numeric"}
              onKeyDown={(e) => onKeyDown(e, i)}
              onFocus={() => setBuffer(null)}
              className={cx(
                "rounded px-0.5 caret-transparent outline-none focus:bg-blue-600 focus:text-white",
                seg.value === undefined && !buf && "text-slate-400",
              )}
            >
              {shown}
            </span>
            {i < segments.length - 1 && (
              <span aria-hidden="true" className="px-0.5 text-slate-400">
                {separators[i] ?? ""}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- DateField */

type DateParts = { year?: number; month?: number; day?: number };
const partsOf = (d: Date | null | undefined): DateParts =>
  d ? { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() } : {};

export interface DateFieldProps {
  label?: string;
  value?: Date | null;
  defaultValue?: Date | null;
  onChange?: (date: Date | null) => void;
  min?: Date;
  max?: Date;
  disabled?: boolean;
  readOnly?: boolean;
  /** フォーム送信用（YYYY-MM-DD を hidden input で送る） */
  name?: string;
  description?: string;
  /** 範囲外のときの文言 */
  rangeErrorText?: string;
  className?: string;
}

export function DateField({
  label,
  value,
  defaultValue = null,
  onChange,
  min,
  max,
  disabled,
  readOnly,
  name,
  description,
  rangeErrorText = "選べる範囲の外の日付です",
  className,
}: DateFieldProps) {
  const id = useId();
  const controlled = value !== undefined;
  const [parts, setParts] = useState<DateParts>(() =>
    partsOf(controlled ? value : defaultValue),
  );
  const lastEmitted = useRef<number | null>(
    (controlled ? value : defaultValue)?.getTime() ?? null,
  );

  // 外から value が変わったら区切りを合わせる（自分が渡した値なら何もしない）
  useEffect(() => {
    if (!controlled) return;
    const t = value ? startOf(value).getTime() : null;
    if (t === lastEmitted.current) return;
    lastEmitted.current = t;
    setParts(partsOf(value));
  }, [controlled, value]);

  const complete =
    parts.year !== undefined &&
    parts.month !== undefined &&
    parts.day !== undefined;
  const date = complete
    ? makeDate(parts.year!, parts.month!, parts.day!)
    : null;
  const outOfRange = date !== null && !isDateInRange(date, min, max);

  function update(next: DateParts) {
    // 月・年を変えて日が月末を超えたら丸める
    if (next.day !== undefined && next.month !== undefined) {
      const last = daysInMonth(next.year ?? 2000, next.month);
      if (next.day > last) next = { ...next, day: last };
    }
    setParts(next);
    const done =
      next.year !== undefined &&
      next.month !== undefined &&
      next.day !== undefined;
    const d = done ? makeDate(next.year!, next.month!, next.day!) : null;
    const emit = d && isDateInRange(d, min, max) ? d : null;
    const t = emit?.getTime() ?? null;
    if (t !== lastEmitted.current) {
      lastEmitted.current = t;
      onChange?.(emit);
    }
  }

  const year = new Date().getFullYear();
  const dayMax = parts.month
    ? daysInMonth(parts.year ?? 2000, parts.month)
    : 31;
  const segments: SegmentSpec[] = [
    {
      key: "year",
      label: "年",
      min: 1,
      max: 9999,
      digits: 4,
      placeholder: "yyyy",
      value: parts.year,
      initial:
        min && year < min.getFullYear()
          ? min.getFullYear()
          : max && year > max.getFullYear()
            ? max.getFullYear()
            : year,
    },
    {
      key: "month",
      label: "月",
      min: 1,
      max: 12,
      digits: 2,
      placeholder: "mm",
      value: parts.month,
      initial: new Date().getMonth() + 1,
    },
    {
      key: "day",
      label: "日",
      min: 1,
      max: dayMax,
      digits: 2,
      placeholder: "dd",
      value: parts.day,
      initial: Math.min(new Date().getDate(), dayMax),
    },
  ];

  const descId = `${id}-desc`;
  const errId = `${id}-err`;
  const describedBy =
    [description && descId, outOfRange && errId].filter(Boolean).join(" ") ||
    undefined;
  const iso = date
    ? `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    : "";

  return (
    <div className={cx("inline-flex flex-col gap-1", className)}>
      {label && (
        <span id={`${id}-label`} className="text-sm font-medium text-slate-800">
          {label}
        </span>
      )}
      <Segments
        segments={segments}
        separators={["/", "/"]}
        onSegment={(key, v) => update({ ...parts, [key]: v })}
        disabled={disabled}
        readOnly={readOnly}
        invalid={outOfRange}
        labelId={label ? `${id}-label` : undefined}
        describedBy={describedBy}
      />
      {name && (
        <input type="hidden" name={name} value={outOfRange ? "" : iso} />
      )}
      {description && (
        <span id={descId} className="text-xs text-slate-500">
          {description}
        </span>
      )}
      {outOfRange && (
        <span id={errId} role="alert" className="text-xs text-red-600">
          {rangeErrorText}
        </span>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- TimeField */

export interface TimeFieldProps {
  label?: string;
  /** "HH:MM" または "HH:MM:SS"（24 時間）。未入力は null */
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (time: string | null) => void;
  /** 12 = 午前／午後で表示、24 = 0〜23 時 */
  hourCycle?: 12 | 24;
  withSeconds?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  name?: string;
  description?: string;
  /** 午前／午後の表示 */
  amPmLabels?: { am: string; pm: string };
  className?: string;
}

type TimeParts = { h?: number; m?: number; s?: number };
const timePartsOf = (t: string | null | undefined): TimeParts => {
  const p = parseTimeString(t);
  return p ? { h: p.h, m: p.m, s: p.s } : {};
};

export function TimeField({
  label,
  value,
  defaultValue = null,
  onChange,
  hourCycle = 24,
  withSeconds = false,
  disabled,
  readOnly,
  name,
  description,
  amPmLabels = { am: "午前", pm: "午後" },
  className,
}: TimeFieldProps) {
  const id = useId();
  const controlled = value !== undefined;
  const [parts, setParts] = useState<TimeParts>(() =>
    timePartsOf(controlled ? value : defaultValue),
  );
  // 12 時間表記で時が未入力のときの午前／午後
  const [pmOnly, setPmOnly] = useState<boolean | undefined>(undefined);
  const lastEmitted = useRef<string | null>(
    controlled ? (value ?? null) : defaultValue,
  );

  useEffect(() => {
    if (!controlled) return;
    const v = value ?? null;
    if (v === lastEmitted.current) return;
    lastEmitted.current = v;
    setParts(timePartsOf(v));
  }, [controlled, value]);

  function update(next: TimeParts) {
    setParts(next);
    const done =
      next.h !== undefined &&
      next.m !== undefined &&
      (!withSeconds || next.s !== undefined);
    const t = done
      ? formatTimeString(next.h!, next.m!, next.s ?? 0, withSeconds)
      : null;
    if (t !== lastEmitted.current) {
      lastEmitted.current = t;
      onChange?.(t);
    }
  }

  const twelve = hourCycle === 12;
  const h12 = parts.h !== undefined ? to12Hour(parts.h) : undefined;
  const pm = h12 ? h12.pm : pmOnly;

  const segments: SegmentSpec[] = useMemo(() => {
    const list: SegmentSpec[] = [
      twelve
        ? {
            key: "h",
            label: "時",
            min: 1,
            max: 12,
            digits: 2,
            placeholder: "--",
            value: h12?.hour,
            initial: 12,
          }
        : {
            key: "h",
            label: "時",
            min: 0,
            max: 23,
            digits: 2,
            placeholder: "--",
            value: parts.h,
            initial: 0,
          },
      {
        key: "m",
        label: "分",
        min: 0,
        max: 59,
        digits: 2,
        placeholder: "--",
        value: parts.m,
        initial: 0,
      },
    ];
    if (withSeconds)
      list.push({
        key: "s",
        label: "秒",
        min: 0,
        max: 59,
        digits: 2,
        placeholder: "--",
        value: parts.s,
        initial: 0,
      });
    if (twelve)
      list.push({
        key: "period",
        label: "午前・午後",
        min: 0,
        max: 1,
        digits: 1,
        placeholder: "--",
        value: pm === undefined ? undefined : pm ? 1 : 0,
        initial: 0,
        text: (v) => (v ? amPmLabels.pm : amPmLabels.am),
        valueText: (v) => (v ? amPmLabels.pm : amPmLabels.am),
        letters: { a: 0, p: 1 },
      });
    return list;
  }, [twelve, withSeconds, parts, h12, pm, amPmLabels]);

  function onSegment(key: string, v: number | undefined) {
    if (key === "h") {
      if (v === undefined) return update({ ...parts, h: undefined });
      return update({ ...parts, h: twelve ? from12Hour(v, pm ?? false) : v });
    }
    if (key === "period") {
      const isPm = v === undefined ? undefined : v === 1;
      setPmOnly(isPm);
      if (parts.h !== undefined && isPm !== undefined)
        update({ ...parts, h: from12Hour(to12Hour(parts.h).hour, isPm) });
      return;
    }
    update({ ...parts, [key]: v });
  }

  const descId = `${id}-desc`;
  const t =
    parts.h !== undefined &&
    parts.m !== undefined &&
    (!withSeconds || parts.s !== undefined)
      ? formatTimeString(parts.h, parts.m, parts.s ?? 0, withSeconds)
      : "";

  return (
    <div className={cx("inline-flex flex-col gap-1", className)}>
      {label && (
        <span id={`${id}-label`} className="text-sm font-medium text-slate-800">
          {label}
        </span>
      )}
      <Segments
        segments={segments}
        separators={withSeconds ? [":", ":", " "] : [":", " "]}
        onSegment={onSegment}
        disabled={disabled}
        readOnly={readOnly}
        labelId={label ? `${id}-label` : undefined}
        describedBy={description ? descId : undefined}
      />
      {name && <input type="hidden" name={name} value={t} />}
      {description && (
        <span id={descId} className="text-xs text-slate-500">
          {description}
        </span>
      )}
    </div>
  );
}
