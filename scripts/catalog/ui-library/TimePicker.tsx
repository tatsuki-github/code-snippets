/**
 * TimePicker — 手入力と候補リストで時刻（HH:MM）を選ぶ入力
 *
 * 設計参考: Material UI TimePicker, Vuetify v-time-picker, Google カレンダーの時刻入力
 * - 「930」「9:30」「９時３０分」「21時」など全角・区切りなしの入力も HH:MM に正規化する（確定は blur / Enter）
 * - step 分刻みの候補を listbox で表示。開いたときは現在値に最も近い候補へスクロール
 * - min / max（HH:MM）の範囲外は候補に出さず、手入力でもエラーにする
 */

import { KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";

/** "930" "9:30" "９時３０分" "21時" "2130" を "09:30" 形式へ。解釈できなければ null */
export function parseTime(input: string): string | null {
  const s = input
    .replace(/[０-９：]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\s/g, "")
    .replace(/時半$/, ":30")
    .replace(/時/, ":")
    .replace(/分$/, "");
  let h: number;
  let m: number;
  let match = /^(\d{1,2}):(\d{0,2})$/.exec(s);
  if (match) {
    h = Number(match[1]);
    m = match[2] ? Number(match[2]) : 0;
  } else if ((match = /^(\d{1,4})$/.exec(s))) {
    const d = match[1]!;
    if (d.length <= 2) [h, m] = [Number(d), 0];
    else [h, m] = [Number(d.slice(0, -2)), Number(d.slice(-2))];
  } else return null;
  if (h > 23 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMinutes = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

export function timeOptions(step: number, min = "00:00", max = "23:59"): string[] {
  const out: string[] = [];
  for (let t = 0; t < 24 * 60; t += step) if (t >= toMinutes(min) && t <= toMinutes(max)) out.push(fromMinutes(t));
  return out;
}

interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  step?: number;
  min?: string;
  max?: string;
  className?: string;
}

export function TimePicker({ value, onChange, label, step = 30, min, max, className = "" }: TimePickerProps) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);
  const options = useMemo(() => timeOptions(step, min, max), [step, min, max]);

  useEffect(() => setDraft(value), [value]);

  // 開いたら現在値に最も近い候補を選択位置にする
  useEffect(() => {
    if (!open) return;
    const base = parseTime(draft) ?? value;
    const target = base ? toMinutes(base) : 9 * 60;
    let best = 0;
    options.forEach((o, i) => {
      if (Math.abs(toMinutes(o) - target) < Math.abs(toMinutes(options[best]!) - target)) best = i;
    });
    setActive(options.length ? best : -1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function commit(raw: string) {
    if (!raw.trim()) {
      setError("");
      onChange("");
      return;
    }
    const t = parseTime(raw);
    if (!t) return setError("時刻を 9:30 の形式で入力してください");
    if ((min && t < min) || (max && t > max)) return setError(`${min ?? "00:00"}〜${max ?? "23:59"} の範囲で入力してください`);
    setError("");
    setDraft(t);
    onChange(t);
  }

  function pick(t: string) {
    commit(t);
    setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      setActive((i) => Math.min(Math.max(i + (e.key === "ArrowDown" ? 1 : -1), 0), options.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && active >= 0 && parseTime(draft) === null) pick(options[active]!);
      else {
        commit(draft);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setDraft(value);
    }
  }

  const listId = `${id}-list`;
  return (
    <div className={`relative w-40 ${className}`}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </label>
      )}
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-o${active}` : undefined}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        inputMode="numeric"
        placeholder="9:00"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          commit(draft);
        }}
        onKeyDown={onKeyDown}
        className={`w-full rounded-md border px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 ${error ? "border-red-400 focus:ring-red-500" : "border-slate-300 focus:ring-blue-500"}`}
      />
      {open && options.length > 0 && (
        <ul ref={listRef} id={listId} role="listbox" aria-label={label ?? "時刻"} className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg">
          {options.map((t, i) => (
            <li
              key={t}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={t === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(t)}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-1.5 text-sm tabular-nums ${i === active ? "bg-blue-50 text-blue-700" : "text-slate-800"} ${t === value ? "font-semibold" : ""}`}
            >
              {t}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={`${id}-err`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
