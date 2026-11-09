/**
 * 時間貸し駐車場の料金計算（商業施設・コインパーキング）。時間帯ごとの単価（昼 30 分 200 円・夜 60 分 100 円など）、
 * 入庫からの 24 時間ごとの最大料金、短時間の無料（グレース）、お買い上げ金額などによる無料時間（入庫時刻から差し引く）を扱う純粋関数。
 * 時刻は日本時間（+9、夏時間なし）で時間帯を判定する。単位時間は「始まった時点の時間帯の単価」で数え、途中で出庫しても 1 単位分かかる。
 */
export type Band = { from: string; to: string; unitMin: number; price: number }; // 'HH:MM'。to < from は日をまたぐ（22:00〜08:00）
export type Tariff = { bands: readonly Band[]; graceMin?: number; maxPer24h?: number; maxStayDays?: number };
export type FreeRule = { minAmount: number; freeMin: number };
export type FeeResult = { stayMin: number; freeMin: number; fee: number; units: number; capped: boolean; windows: { from: Date; fee: number; capped: boolean }[] };

const MIN = 60_000;
const toMin = (s: string) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s);
  if (!m) throw new RangeError(`invalid time: ${s}`);
  return Number(m[1]) * 60 + Number(m[2]);
};
/** 1 日 1440 分のどの分がどの時間帯かの表を作る。重なり・抜けがあれば例外（料金表の登録時に検査できる）。 */
export function compileBands(bands: readonly Band[]): Band[] {
  const owner: (Band | undefined)[] = new Array(1440);
  for (const b of bands) {
    if (!Number.isInteger(b.unitMin) || b.unitMin < 1 || b.unitMin > 1440) throw new RangeError('unitMin must be 1-1440');
    if (!Number.isSafeInteger(b.price) || b.price < 0) throw new RangeError('price must be a non-negative integer');
    const f = toMin(b.from), t = toMin(b.to);
    const len = t > f ? t - f : 1440 - f + t; // from === to は 24 時間
    for (let i = 0; i < len; i++) {
      const k = (f + i) % 1440;
      if (owner[k]) throw new RangeError(`bands overlap at ${String(Math.floor(k / 60)).padStart(2, '0')}:${String(k % 60).padStart(2, '0')}`);
      owner[k] = b;
    }
  }
  const gap = owner.findIndex((x) => !x);
  if (gap >= 0) throw new RangeError(`bands do not cover ${String(Math.floor(gap / 60)).padStart(2, '0')}:${String(gap % 60).padStart(2, '0')}`);
  return owner as Band[];
}
const jstMinuteOfDay = (t: number) => Math.floor((((t + 9 * 3600_000) % 86_400_000) + 86_400_000) % 86_400_000 / MIN);

/**
 * お買い上げ金額（その日の合計など）から無料時間を求める。条件を満たす中で最も長いものを 1 つだけ適用する（段階の加算はしない）。
 * 例: [{ minAmount: 2000, freeMin: 120 }, { minAmount: 5000, freeMin: 180 }] で 5,400 円 → 180 分。
 */
export function freeMinutesFor(amount: number, rules: readonly FreeRule[]): number {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError('amount must be a non-negative integer');
  return rules.filter((r) => amount >= r.minAmount).reduce((m, r) => Math.max(m, r.freeMin), 0);
}

/**
 * 入庫 entry から出庫 exit までの料金。
 * - graceMin: 滞在がこの分数以内なら無料（入庫後すぐの出庫・入れ間違い）。超えたら最初から課金する。
 * - freeMin: 無料時間（サービス券・お買い上げ特典の合計）。入庫時刻から差し引き、その後の時間に課金する。
 * - maxPer24h: 入庫から 24 時間ごとの上限。
 * 滞在が maxStayDays（既定 31 日）を超える場合は例外（長期の放置車両は別の扱いにする）。
 */
export function parkingFee(entry: Date, exit: Date, t: Tariff, o: { freeMin?: number } = {}): FeeResult {
  const e0 = entry.getTime(), e1 = exit.getTime();
  if (!Number.isFinite(e0) || !Number.isFinite(e1) || e1 < e0) throw new RangeError('exit must be after entry');
  if (e1 - e0 > (t.maxStayDays ?? 31) * 86_400_000) throw new RangeError('stay is too long');
  const freeMin = o.freeMin ?? 0;
  if (!Number.isInteger(freeMin) || freeMin < 0) throw new RangeError('freeMin must be a non-negative integer');
  const table = compileBands(t.bands);
  const stayMin = Math.ceil((e1 - e0) / MIN);
  const empty = { stayMin, freeMin, fee: 0, units: 0, capped: false, windows: [] };
  if (stayMin <= (t.graceMin ?? 0)) return empty;
  const windows: { from: Date; raw: number }[] = [];
  let units = 0;
  for (let cur = e0 + freeMin * MIN; cur < e1; ) {
    const band = table[jstMinuteOfDay(cur)]!;
    const w = Math.floor((cur - e0) / 86_400_000);
    windows[w] ??= { from: new Date(e0 + w * 86_400_000), raw: 0 };
    windows[w]!.raw += band.price;
    units++;
    cur += band.unitMin * MIN;
  }
  const out = windows.filter(Boolean).map((x) => {
    const capped = t.maxPer24h !== undefined && x.raw > t.maxPer24h;
    return { from: x.from, fee: capped ? t.maxPer24h! : x.raw, capped };
  });
  return { stayMin, freeMin, fee: out.reduce((n, x) => n + x.fee, 0), units, capped: out.some((x) => x.capped), windows: out };
}
