/**
 * 日付・数値・相対時刻の書式をアプリ全体で揃える小さなヘルパー（next-intl 4 の useFormatter / getFormatter の上に載せる）。
 * - 書式の種類（date / dateTime / time / number / percent / currency / compact / bytes / relative / range / list）を 1 か所で決め、画面ごとの指定のばらつきをなくす。
 * - 値は Date・数値（ミリ秒）・ISO 文字列を受け付け、null / undefined / 不正な日付は fallback（既定 '—'）にする（"Invalid Date" を画面に出さない）。
 * - relative は maxRelativeDays を超えたら日付の表示に切り替える（「320 日前」より「2025/01/12」が読みやすい）。
 * - 言語とタイムゾーンは next-intl の設定（i18n/request.ts の timeZone）に従う。サーバーとブラウザで同じ結果になる。
 *
 * 置き場所: src/i18n/format.ts。
 *   Server Component:  const f = await getAppFormat();            Client Component:  const f = useAppFormat();
 * 注意:
 * - 相対時刻の基準（now）を描画のたびに new Date() にすると、サーバーとブラウザで値が変わりハイドレーションの警告になる。
 *   useNow({ updateInterval: 60_000 }) か getNow() の値を now に渡す。
 * - 通貨は金額の単位を取り違えないよう、呼び出し側で通貨コード（ISO 4217）を必ず決める（既定 JPY）。円は小数を出さない。
 */
import { useFormatter, type createFormatter, type DateTimeFormatOptions, type Formats, type NumberFormatOptions } from 'next-intl';
import { getFormatter } from 'next-intl/server';

export type Formatter = ReturnType<typeof createFormatter>;
export type DateInput = Date | number | string | null | undefined;

/** アプリの書式。getRequestConfig の formats に渡すと、t('…', { d }) の {d, date, short} などでも同じ書式を使える。 */
export const formats = {
  dateTime: {
    short: { year: 'numeric', month: '2-digit', day: '2-digit' },
    long: { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' },
    time: { hour: '2-digit', minute: '2-digit' },
    dateTime: { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' },
  },
  number: {
    integer: { maximumFractionDigits: 0 },
    decimal: { minimumFractionDigits: 0, maximumFractionDigits: 2 },
    percent: { style: 'percent', maximumFractionDigits: 1 },
    compact: { notation: 'compact', maximumFractionDigits: 1 },
  },
  list: {
    and: { type: 'conjunction', style: 'long' },
    or: { type: 'disjunction', style: 'long' },
  },
} satisfies Formats;

export type AppFormatOptions = {
  /** 値がないとき・不正なときの表示（既定 '—'）。 */
  fallback?: string;
  /** 既定の通貨（既定 'JPY'）。 */
  currency?: string;
  /** relative でこの日数を超えたら日付で表示する（既定 30。Infinity で常に相対）。 */
  maxRelativeDays?: number;
};

const DAY_MS = 86_400_000;

/** 入力を Date にする。不正なら null。 */
export function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Formatter（useFormatter() / await getFormatter() の戻り値）からアプリの書式関数をまとめて作る。 */
export function createAppFormat(f: Formatter, opts: AppFormatOptions = {}) {
  const fallback = opts.fallback ?? '—';
  const currencyCode = opts.currency ?? 'JPY';
  const maxRelativeDays = opts.maxRelativeDays ?? 30;
  const num = (v: number | bigint | null | undefined, o: NumberFormatOptions) =>
    v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v)) ? fallback : f.number(v, o);
  const dt = (v: DateInput, o: DateTimeFormatOptions) => {
    const d = toDate(v);
    return d ? f.dateTime(d, o) : fallback;
  };

  return {
    /** 2026/11/28 */
    date: (v: DateInput) => dt(v, formats.dateTime.short),
    /** 2026年11月28日(土) */
    longDate: (v: DateInput) => dt(v, formats.dateTime.long),
    /** 09:05 */
    time: (v: DateInput) => dt(v, formats.dateTime.time),
    /** 2026/11/28 09:05 */
    dateTime: (v: DateInput) => dt(v, formats.dateTime.dateTime),
    /** 1,234.56（小数は 2 桁まで） */
    number: (v: number | bigint | null | undefined) => num(v, formats.number.decimal),
    /** 1,235（四捨五入） */
    integer: (v: number | bigint | null | undefined) => num(v, formats.number.integer),
    /** 比率（0.125 → 12.5%）。 */
    percent: (ratio: number | null | undefined) => num(ratio, formats.number.percent),
    /** 1.2万 / 12K */
    compact: (v: number | null | undefined) => num(v, formats.number.compact),
    /** ¥1,234 / $12.50。通貨ごとの小数の桁は Intl に任せる。 */
    currency: (v: number | bigint | null | undefined, currency = currencyCode) => num(v, { style: 'currency', currency }),
    /** ファイルの大きさ（1024 進。1.5 MB）。 */
    bytes: (v: number | null | undefined) => {
      if (v === null || v === undefined || !Number.isFinite(v) || v < 0) return fallback;
      const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;
      let i = 0;
      let n = v;
      while (n >= 1024 && i < units.length - 1) {
        n /= 1024;
        i++;
      }
      return f.number(n, { style: 'unit', unit: units[i], unitDisplay: 'short', maximumFractionDigits: i === 0 ? 0 : 1 });
    },
    /** 3 分前 / 2 日後。maxRelativeDays を超えたら日付。now は useNow() / getNow() の値を渡す。 */
    relative: (v: DateInput, now: Date | number) => {
      const d = toDate(v);
      const base = toDate(now);
      if (!d || !base) return fallback;
      if (Math.abs(d.getTime() - base.getTime()) > maxRelativeDays * DAY_MS) return f.dateTime(d, formats.dateTime.short);
      return f.relativeTime(d, { now: base, style: 'long' });
    },
    /** 2026/11/28～12/3（同じ部分は Intl がまとめる）。どちらかが不正なら fallback。 */
    range: (start: DateInput, end: DateInput) => {
      const s = toDate(start);
      const e = toDate(end);
      if (!s || !e) return fallback;
      return s <= e ? f.dateTimeRange(s, e, formats.dateTime.short) : f.dateTimeRange(e, s, formats.dateTime.short);
    },
    /** A、B、C / A, B, and C */
    list: (items: Iterable<string>, kind: 'and' | 'or' = 'and') => {
      const arr = [...items].filter((x) => x !== '');
      return arr.length ? f.list(arr, formats.list[kind]) : fallback;
    },
  };
}

export type AppFormat = ReturnType<typeof createAppFormat>;

/** Client Component（または非 async の Server Component）用。 */
export function useAppFormat(opts?: AppFormatOptions): AppFormat {
  return createAppFormat(useFormatter(), opts);
}

/** async の Server Component・generateMetadata・Server Action 用。 */
export async function getAppFormat(opts?: AppFormatOptions & { locale?: string }): Promise<AppFormat> {
  return createAppFormat(await getFormatter(opts?.locale ? { locale: opts.locale } : undefined), opts);
}
