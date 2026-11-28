/**
 * PhoneInput — 国・地域を選んで電話番号を入れ、E.164（+81901234…）で受け取る入力欄
 *
 * 設計参考: Mantine PhoneInput
 * - 主要 11 か国・地域（既定は日本）。国番号は native select で選び、番号欄は国内の書き方（先頭 0 付き）のまま入力できる
 * - toE164 は記号・空白・全角数字を除き、国内の先頭 0（トランクプレフィックス）を落として国番号を付ける
 * - parseE164 は国番号の最長一致で国を判定する。「+81…」を貼り付けると国も自動で切り替わる
 * - 入力中は国ごとの区切り（日本は 090-1234-5678 ／ 03-1234-5678 など）で表示し、桁数が合わなければぼかし時に aria-invalid
 */

import { ChangeEvent, useId, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface Country {
  code: string;
  name: string;
  dial: string;
  flag: string;
  /** 国内表記の先頭に付く 0 など */
  trunk?: string;
  /** 国番号を除いた桁数の範囲 */
  length: [number, number];
  /** 区切りの桁数（国内表記の桁で数える） */
  groups: number[];
  example: string;
}

export const COUNTRIES: Country[] = [
  {
    code: "JP",
    name: "日本",
    dial: "81",
    flag: "🇯🇵",
    trunk: "0",
    length: [9, 10],
    groups: [3, 4, 4],
    example: "090-1234-5678",
  },
  {
    code: "US",
    name: "アメリカ",
    dial: "1",
    flag: "🇺🇸",
    length: [10, 10],
    groups: [3, 3, 4],
    example: "201-555-0123",
  },
  {
    code: "GB",
    name: "イギリス",
    dial: "44",
    flag: "🇬🇧",
    trunk: "0",
    length: [9, 10],
    groups: [5, 6],
    example: "07400 123456",
  },
  {
    code: "KR",
    name: "韓国",
    dial: "82",
    flag: "🇰🇷",
    trunk: "0",
    length: [8, 10],
    groups: [3, 4, 4],
    example: "010-1234-5678",
  },
  {
    code: "CN",
    name: "中国",
    dial: "86",
    flag: "🇨🇳",
    trunk: "0",
    length: [10, 11],
    groups: [3, 4, 4],
    example: "131 2345 6789",
  },
  {
    code: "TW",
    name: "台湾",
    dial: "886",
    flag: "🇹🇼",
    trunk: "0",
    length: [8, 9],
    groups: [4, 3, 3],
    example: "0912 345 678",
  },
  {
    code: "SG",
    name: "シンガポール",
    dial: "65",
    flag: "🇸🇬",
    length: [8, 8],
    groups: [4, 4],
    example: "8123 4567",
  },
  {
    code: "AU",
    name: "オーストラリア",
    dial: "61",
    flag: "🇦🇺",
    trunk: "0",
    length: [9, 9],
    groups: [4, 3, 3],
    example: "0412 345 678",
  },
  {
    code: "IN",
    name: "インド",
    dial: "91",
    flag: "🇮🇳",
    trunk: "0",
    length: [10, 10],
    groups: [5, 5],
    example: "81234 56789",
  },
  {
    code: "DE",
    name: "ドイツ",
    dial: "49",
    flag: "🇩🇪",
    trunk: "0",
    length: [6, 11],
    groups: [4, 8],
    example: "01512 3456789",
  },
  {
    code: "FR",
    name: "フランス",
    dial: "33",
    flag: "🇫🇷",
    trunk: "0",
    length: [9, 9],
    groups: [2, 2, 2, 2, 2],
    example: "06 12 34 56 78",
  },
];

const byCode = (code: string) =>
  COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];

/** 数字だけにする（全角数字も半角に） */
export const digitsOnly = (s: string) =>
  s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\D/g, "");

/** 国内の番号 → 国番号を除いた番号（先頭のトランクプレフィックスを落とす） */
export function nationalSignificant(
  country: Country,
  national: string,
): string {
  const d = digitsOnly(national);
  return country.trunk && d.startsWith(country.trunk)
    ? d.slice(country.trunk.length)
    : d;
}

/** 国と国内表記の番号 → E.164（空なら ""） */
export function toE164(countryCode: string, national: string): string {
  const c = byCode(countryCode);
  const n = nationalSignificant(c, national);
  return n ? `+${c.dial}${n}` : "";
}

/** E.164 → 国と国内表記の数字（国番号の最長一致。分からなければ null） */
export function parseE164(
  e164: string,
): { country: Country; national: string } | null {
  const t = e164.trim();
  if (!t.startsWith("+") && !t.startsWith("00")) return null;
  const d = digitsOnly(t.startsWith("00") ? t.slice(2) : t);
  const match = [...COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => d.startsWith(c.dial));
  if (!match) return null;
  const rest = d.slice(match.dial.length);
  return { country: match, national: (match.trunk ?? "") + rest };
}

/** 国番号を除いた桁数が国の範囲に入るか */
export function isPossiblePhone(
  countryCode: string,
  national: string,
): boolean {
  const c = byCode(countryCode);
  const n = nationalSignificant(c, national).length;
  return n >= c.length[0] && n <= c.length[1];
}

/** 国内表記の数字を区切って表示用に整える */
export function formatNational(countryCode: string, national: string): string {
  const c = byCode(countryCode);
  const d = digitsOnly(national);
  let groups = c.groups;
  if (c.code === "JP") {
    // 携帯・IP（090/080/070/050）は 3-4-4、フリーダイヤル 0120 は 4-3-3、東京・大阪（03/06）は 2-4-4、ほかは 3-3-4
    groups = /^0[5789]0/.test(d)
      ? [3, 4, 4]
      : d.startsWith("0120")
        ? [4, 3, 3]
        : /^0[36]/.test(d)
          ? [2, 4, 4]
          : [3, 3, 4];
  }
  const sep = ["JP", "US", "KR"].includes(c.code) ? "-" : " ";
  const parts: string[] = [];
  let i = 0;
  for (let g = 0; g < groups.length && i < d.length; g++) {
    const len = g === groups.length - 1 ? d.length - i : groups[g];
    parts.push(d.slice(i, i + len));
    i += len;
  }
  return parts.join(sep);
}

export interface PhoneInputProps {
  label?: string;
  /** E.164（"+819012345678"）。未入力は "" */
  value?: string;
  defaultValue?: string;
  onChange?: (
    e164: string,
    detail: { country: string; national: string; valid: boolean },
  ) => void;
  defaultCountry?: string;
  /** 一覧に出す国（code の配列）。省略で全部 */
  countries?: string[];
  description?: string;
  invalidText?: string;
  disabled?: boolean;
  name?: string;
  className?: string;
}

export function PhoneInput({
  label,
  value,
  defaultValue,
  onChange,
  defaultCountry = "JP",
  countries,
  description,
  invalidText = "電話番号の桁数が正しくありません",
  disabled,
  name,
  className,
}: PhoneInputProps) {
  const id = useId();
  const initial = parseE164(value ?? defaultValue ?? "");
  const [country, setCountry] = useState(
    initial?.country.code ?? defaultCountry,
  );
  const [national, setNational] = useState(
    initial ? formatNational(initial.country.code, initial.national) : "",
  );
  const [touched, setTouched] = useState(false);
  const list = countries
    ? COUNTRIES.filter((c) => countries.includes(c.code))
    : COUNTRIES;

  // 制御時: 外の value がいまの表示と違えば合わせる
  const [lastValue, setLastValue] = useState(value);
  if (value !== undefined && value !== lastValue) {
    setLastValue(value);
    if (value !== toE164(country, national)) {
      const p = parseE164(value);
      setCountry(p?.country.code ?? country);
      setNational(p ? formatNational(p.country.code, p.national) : "");
    }
  }

  function emit(nextCountry: string, nextNational: string) {
    const e164 = toE164(nextCountry, nextNational);
    setLastValue(e164);
    onChange?.(e164, {
      country: nextCountry,
      national: digitsOnly(nextNational),
      valid: isPossiblePhone(nextCountry, nextNational),
    });
  }

  function onNumber(e: ChangeEvent<HTMLInputElement>) {
    const text = e.target.value;
    const p = parseE164(text);
    if (p) {
      // 「+81 90…」の貼り付け → 国も切り替える
      const n = formatNational(p.country.code, p.national);
      setCountry(p.country.code);
      setNational(n);
      return emit(p.country.code, n);
    }
    if (text.trim().startsWith("+")) {
      // 国番号を打っている途中（「+8」など）はそのまま見せる
      setNational(text.replace(/[^+\d]/g, ""));
      return;
    }
    const n = formatNational(country, text);
    setNational(n);
    emit(country, n);
  }

  const c = byCode(country);
  const invalid =
    touched &&
    digitsOnly(national) !== "" &&
    !isPossiblePhone(country, national);
  const e164 = toE164(country, national);

  return (
    <div className={cx("inline-flex flex-col gap-1", className)}>
      {label && (
        <label
          htmlFor={`${id}-number`}
          className="text-sm font-medium text-slate-800"
        >
          {label}
        </label>
      )}
      <div
        className={cx(
          "flex items-stretch overflow-hidden rounded-md border bg-white shadow-sm",
          invalid
            ? "border-red-500"
            : "border-slate-300 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/30",
          disabled && "opacity-50",
        )}
      >
        <select
          aria-label="国・地域"
          value={country}
          disabled={disabled}
          onChange={(e) => {
            setCountry(e.target.value);
            emit(e.target.value, national);
          }}
          className="border-r border-slate-200 bg-slate-50 py-2 pl-2 pr-1 text-sm text-slate-700 outline-none"
        >
          {list.map((x) => (
            <option key={x.code} value={x.code}>
              {x.flag} {x.name} +{x.dial}
            </option>
          ))}
        </select>
        <input
          id={`${id}-number`}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={national}
          disabled={disabled}
          placeholder={c.example}
          aria-invalid={invalid || undefined}
          aria-describedby={
            [description && `${id}-desc`, invalid && `${id}-err`]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onChange={onNumber}
          onBlur={() => setTouched(true)}
          className="min-w-0 flex-1 px-3 py-2 text-sm tabular-nums text-slate-800 outline-none placeholder:text-slate-300"
        />
      </div>
      {name && <input type="hidden" name={name} value={e164} />}
      {description && (
        <span id={`${id}-desc`} className="text-xs text-slate-500">
          {description}
        </span>
      )}
      {invalid && (
        <span id={`${id}-err`} role="alert" className="text-xs text-red-600">
          {invalidText}
        </span>
      )}
    </div>
  );
}
