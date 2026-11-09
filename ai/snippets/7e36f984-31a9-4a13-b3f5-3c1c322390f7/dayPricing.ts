/**
 * 日別ランクの入場料金（テーマパーク・スキー場・水族館など「繁忙日ほど高い」カレンダー料金）。来園日のランク決定、年齢区分、前売割引、年間パスの利用できない日。
 * - rankOf: 来園日のランク。優先順位は 個別の指定日 > 期間（春休み・夏休みなど。先に書いたもの優先）> 祝日 > 土日 > 平日
 * - ageOn / categoryOf: 来園日時点の満年齢（年齢のとなえ方に関する法律どおり、誕生日の前日に年をとる）と、年齢区分（既定: 0〜2 歳 幼児・3〜11 歳 小人・12〜64 歳 大人・65 歳〜 シニア）
 * - ticketPrice: ランク × 区分の料金表（税込）から、前売割引（購入日から来園日までの日数に応じた割引率。割引後は unit 円未満切り捨て）を引いた金額
 * - passUsable: 年間パスが使えない日（指定したランクの日）かどうか
 * 日付は 'YYYY-MM-DD'（日本時間の暦の日付）。金額は円の整数。
 */
const DAY = 86_400_000;
const num = (s: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
};
const dow = (s: string) => new Date(num(s) * DAY).getUTCDay();

export type Season = { from: string; to: string; rank: string };
export type Calendar = {
  /** 個別の指定日（特別な日・休園扱いなど）。 */ overrides?: Readonly<Record<string, string>>;
  seasons?: readonly Season[];
  weekdayRank: string; weekendRank: string; /** 祝日のランク（省略は土日と同じ）。 */ holidayRank?: string;
  isHoliday?: (date: string) => boolean;
};
export function rankOf(date: string, cal: Calendar): string {
  num(date);
  const o = cal.overrides?.[date];
  if (o !== undefined) return o;
  for (const s of cal.seasons ?? []) { if (num(s.to) < num(s.from)) throw new RangeError(`season is reversed: ${s.from}`); if (date >= s.from && date <= s.to) return s.rank; }
  if (cal.isHoliday?.(date)) return cal.holidayRank ?? cal.weekendRank;
  const w = dow(date);
  return w === 0 || w === 6 ? cal.weekendRank : cal.weekdayRank;
}

/** 来園日時点の満年齢。誕生日の前日に 1 歳をとる（年齢計算ニ関スル法律）。2/29 生まれは平年は 3/1 を誕生日として数える。 */
export function ageOn(birth: string, date: string): number {
  const b = num(birth); const d = num(date);
  if (d < b) throw new RangeError('date is before birth');
  const [by, bm, bd] = birth.split('-').map(Number) as [number, number, number];
  const next = new Date((d + 1) * DAY); // 翌日が誕生日以降なら年をとっている
  let age = next.getUTCFullYear() - by;
  const nm = next.getUTCMonth() + 1; const nd = next.getUTCDate();
  const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const [am, ad] = bm === 2 && bd === 29 && !leap(next.getUTCFullYear()) ? [3, 1] : [bm, bd];
  if (nm < am || (nm === am && nd < ad)) age--;
  return age;
}
export type AgeBand = { name: string; minAge: number; maxAge: number };
export const DEFAULT_BANDS: readonly AgeBand[] = [{ name: 'infant', minAge: 0, maxAge: 2 }, { name: 'child', minAge: 3, maxAge: 11 }, { name: 'adult', minAge: 12, maxAge: 64 }, { name: 'senior', minAge: 65, maxAge: 150 }];
export function categoryOf(birth: string, date: string, bands: readonly AgeBand[] = DEFAULT_BANDS): string {
  const age = ageOn(birth, date);
  const b = bands.find((x) => age >= x.minAge && age <= x.maxAge);
  if (!b) throw new RangeError(`age ${age} has no category`);
  return b.name;
}

export type PriceTable = Readonly<Record<string, Readonly<Record<string, number>>>>;
export type Advance = { /** 来園日の何日前までに購入すると。 */ daysBefore: number; pct: number };
export type Quote = { rank: string; category: string; base: number; discountPct: number; price: number };
export function ticketPrice(date: string, category: string, cal: Calendar, table: PriceTable, o: { purchasedOn?: string; advance?: readonly Advance[]; unit?: number } = {}): Quote {
  const rank = rankOf(date, cal);
  const base = table[rank]?.[category];
  if (base === undefined) throw new RangeError(`料金表にありません: ${rank} / ${category}`);
  if (!Number.isSafeInteger(base) || base < 0) throw new RangeError('price must be a non-negative integer');
  const unit = o.unit ?? 10;
  if (!Number.isInteger(unit) || unit < 1) throw new RangeError('unit must be a positive integer');
  let pct = 0;
  if (o.purchasedOn !== undefined) {
    const days = num(date) - num(o.purchasedOn);
    if (days < 0) throw new RangeError('purchasedOn is after the visit date');
    let best: Advance | undefined;
    for (const a of o.advance ?? []) {
      if (!Number.isInteger(a.daysBefore) || a.daysBefore < 0 || !(a.pct >= 0 && a.pct <= 100)) throw new RangeError('invalid advance rule');
      if (days >= a.daysBefore && (!best || a.daysBefore > best.daysBefore)) best = a;
    }
    pct = best?.pct ?? 0;
  }
  const price = pct === 0 ? base : Math.floor((base * (100 - pct)) / 100 / unit) * unit;
  return { rank, category, base, discountPct: pct, price };
}

/** 年間パスが使えるか（指定したランクの日は使えない）。 */
export function passUsable(date: string, cal: Calendar, blackoutRanks: readonly string[]): { usable: boolean; rank: string } {
  const rank = rankOf(date, cal);
  return { usable: !blackoutRanks.includes(rank), rank };
}
