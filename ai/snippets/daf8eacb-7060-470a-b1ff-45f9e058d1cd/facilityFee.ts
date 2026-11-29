/**
 * 公共施設・貸し会議室・スタジオの利用料金（時間帯別の単価・利用区分の割増減免・単位時間の切り上げ・1 日の上限・休日加算）。
 * 時刻は 'HH:mm'、金額は円の整数。利用時間が複数の時間帯にまたがる場合は、時間帯ごとに分けて計算する。外部ライブラリ不要。
 */
export type Band = { from: string; to: string; unitMin: number; unitPrice: number }; // 例: 09:00〜12:00 を 60 分 500 円
export type Category = { name: string; multiplier: number }; // 市内・市外・営利・非営利など
export type FeeOptions = {
  bands: Band[];
  start: string;
  end: string;
  category?: Category;
  holiday?: boolean;
  holidayMultiplier?: number;
  dailyCap?: number; // 1 日の上限（区分の掛け率を掛ける前）
  roundTo?: number; // 最終金額の丸め（10 円単位など）。切り上げ
};
export class FeeError extends Error {}

const hm = (t: string) => {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$|^24:00$/.exec(t);
  if (!m) throw new FeeError(`時刻は HH:mm にしてください: ${t}`);
  return t === '24:00' ? 1440 : Number(m[1]) * 60 + Number(m[2]);
};

export function facilityFee(o: FeeOptions) {
  const s = hm(o.start), e = hm(o.end);
  if (e <= s) throw new FeeError('終了は開始より後にしてください');
  const bands = o.bands.map((b) => ({ ...b, f: hm(b.from), t: hm(b.to) })).sort((a, b) => a.f - b.f);
  for (let i = 1; i < bands.length; i++) if (bands[i]!.f < bands[i - 1]!.t) throw new FeeError('時間帯が重なっています');
  const lines: { band: string; minutes: number; units: number; amount: number }[] = [];
  let covered = 0;
  for (const b of bands) {
    const minutes = Math.min(e, b.t) - Math.max(s, b.f);
    if (minutes <= 0) continue;
    if (!(b.unitMin > 0) || !(b.unitPrice >= 0)) throw new FeeError('単位時間・単価が不正です');
    const units = Math.ceil(minutes / b.unitMin); // その時間帯で、単位に満たない分は 1 単位に切り上げ
    lines.push({ band: `${b.from}-${b.to}`, minutes, units, amount: units * b.unitPrice });
    covered += minutes;
  }
  if (covered < e - s) throw new FeeError('料金表にない時間帯が含まれています（利用できない時間）');
  let base = lines.reduce((sum, l) => sum + l.amount, 0);
  const capped = o.dailyCap !== undefined && base > o.dailyCap;
  if (capped) base = o.dailyCap!;
  const mult = (o.category?.multiplier ?? 1) * (o.holiday ? o.holidayMultiplier ?? 1 : 1);
  if (!(mult >= 0)) throw new FeeError('掛け率が不正です');
  let total = Math.round(base * mult * 1e6) / 1e6;
  const unit = o.roundTo ?? 1;
  total = Math.ceil(total / unit - 1e-9) * unit || 0; // 0 円が -0 にならないように
  return { lines, base, capped, multiplier: mult, total };
}
