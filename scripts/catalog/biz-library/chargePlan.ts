/**
 * EV 充電の計画（時間帯別料金で安い時間に充電する）。時間帯別の料金表（夜間割引・ピーク）、1 台の充電計画、契約電力（拠点全体の上限 kW）の中での複数台の計画。
 * - priceAt: 日本時間の時刻から単価（円/kWh）。時間帯は 23:00〜07:00 のように日付をまたげる
 * - planCharging: 差し込みから出発までのスロット（既定 30 分）のうち、単価の安い順（同じ単価なら早い順）に必要な電力量を満たすまで割り当てる。電池への充電量 ÷ 効率 = 系統から買う量
 * - planSite: 複数台。出発の早い順に、拠点の上限（siteKw）に空きのあるスロットへ割り当てる（貪欲法）。ピーク kW も返す
 * - immediateCost: 差し込んですぐ最大出力で充電した場合の費用（節約額の比較用）
 * 時刻は Date またはミリ秒（UTC の絶対時刻）。スロットは境界（スロット幅の倍数の時刻）にそろえ、差し込み・出発が境界でなければ内側に丸める。
 */
const MIN = 60_000;
export type Band = { /** 'HH:MM'（日本時間）。 */ from: string; to: string; yen: number };
export type Tariff = { /** 帯に当たらない時間帯の単価（円/kWh）。 */ base: number; bands: readonly Band[] };
const mins = (t: string): number => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t); if (!m) throw new RangeError(`invalid time: ${t}`); return Number(m[1]) * 60 + Number(m[2]); };
const ms = (t: Date | number): number => { const n = t instanceof Date ? t.getTime() : t; if (!Number.isFinite(n)) throw new RangeError('invalid time'); return n; };

export function checkTariff(t: Tariff): void {
  if (!(Number.isFinite(t.base) && t.base >= 0)) throw new RangeError('base must be a non-negative number');
  for (const b of t.bands) { mins(b.from); mins(b.to); if (!(Number.isFinite(b.yen) && b.yen >= 0)) throw new RangeError('yen must be a non-negative number'); if (b.from === b.to) throw new RangeError('band is empty'); }
}
/** 日本時間の時刻の単価。from ≤ t < to（to が from より前なら翌日にまたがる）。重なる帯は先に書いたものが優先。 */
export function priceAt(tariff: Tariff, at: Date | number): number {
  const jst = new Date(ms(at) + 9 * 3600_000);
  const m = jst.getUTCHours() * 60 + jst.getUTCMinutes();
  for (const b of tariff.bands) { const f = mins(b.from), t = mins(b.to); if (f < t ? m >= f && m < t : m >= f || m < t) return b.yen; }
  return tariff.base;
}

export type Slot = { start: number; end: number; yen: number };
export function buildSlots(from: Date | number, to: Date | number, tariff: Tariff, slotMin = 30): Slot[] {
  checkTariff(tariff);
  if (![5, 10, 15, 20, 30, 60].includes(slotMin)) throw new RangeError('slotMin must be one of 5, 10, 15, 20, 30, 60');
  const w = slotMin * MIN;
  const start = Math.ceil(ms(from) / w) * w; const end = Math.floor(ms(to) / w) * w;
  if ((end - start) / w > 4000) throw new RangeError('期間が長すぎます');
  const out: Slot[] = [];
  for (let t = start; t + w <= end; t += w) out.push({ start: t, end: t + w, yen: priceAt(tariff, t) });
  return out;
}

export type Request = { id?: string; /** 電池に入れたい電力量（kWh）。 */ needKwh: number; /** 充電器の出力（kW）。 */ powerKw: number; plugAt: Date | number; readyBy: Date | number; /** 充電効率（電池へ入る割合、既定 0.9）。 */ efficiency?: number };
export type Alloc = { start: number; end: number; /** 系統から買う電力量（kWh）。 */ kwh: number; yen: number };
export type Plan = { slots: Alloc[]; /** 系統から買う合計（kWh）。 */ gridKwh: number; cost: number; /** 満たせなかった分（電池への kWh）。 */ shortfallKwh: number };
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r2 = (x: number) => Math.round(x * 100) / 100;

function check(req: Request) {
  if (!(Number.isFinite(req.needKwh) && req.needKwh >= 0 && req.needKwh <= 1000)) throw new RangeError('needKwh must be 0..1000');
  if (!(Number.isFinite(req.powerKw) && req.powerKw > 0 && req.powerKw <= 500)) throw new RangeError('powerKw must be > 0 and <= 500');
  const e = req.efficiency ?? 0.9;
  if (!(e > 0 && e <= 1)) throw new RangeError('efficiency must be > 0 and <= 1');
  if (ms(req.readyBy) <= ms(req.plugAt)) throw new RangeError('readyBy must be after plugAt');
  return e;
}
/** slots から、残りの出力に空きがあるものを安い順に使う。cap(slot) はそのスロットで使える最大出力（kW）。 */
function fill(req: Request, slots: readonly Slot[], cap: (s: Slot) => number, slotMin: number): { plan: Plan; used: Map<number, number> } {
  const eff = check(req);
  const h = slotMin / 60;
  let need = req.needKwh / eff; // 系統から買う量
  const order = slots.slice().sort((a, b) => a.yen - b.yen || a.start - b.start);
  const take = new Map<number, number>();
  for (const s of order) {
    if (need <= 1e-9) break;
    const kw = Math.min(req.powerKw, cap(s));
    if (kw <= 1e-9) continue;
    const kwh = Math.min(kw * h, need);
    take.set(s.start, kwh); need -= kwh;
  }
  const alloc: Alloc[] = slots.filter((s) => take.has(s.start)).map((s) => ({ start: s.start, end: s.end, kwh: r3(take.get(s.start)!), yen: s.yen }));
  const grid = take.size ? [...take.values()].reduce((a, b) => a + b, 0) : 0;
  const cost = slots.reduce((sum, s) => sum + (take.get(s.start) ?? 0) * s.yen, 0);
  return { plan: { slots: alloc, gridKwh: r3(grid), cost: r2(cost), shortfallKwh: r3(Math.max(0, need) * eff) }, used: take };
}

export function planCharging(req: Request, tariff: Tariff, o: { slotMin?: number } = {}): Plan {
  const slotMin = o.slotMin ?? 30;
  return fill(req, buildSlots(req.plugAt, req.readyBy, tariff, slotMin), (s) => (void s, req.powerKw), slotMin).plan;
}

/** すぐ最大出力で充電した場合（差し込み直後のスロットから順に）。節約額 = これ − planCharging の cost。 */
export function immediateCost(req: Request, tariff: Tariff, o: { slotMin?: number } = {}): Plan {
  const slotMin = o.slotMin ?? 30; const eff = check(req); const h = slotMin / 60;
  const slots = buildSlots(req.plugAt, req.readyBy, tariff, slotMin);
  let need = req.needKwh / eff; const alloc: Alloc[] = []; let cost = 0;
  for (const s of slots) { if (need <= 1e-9) break; const kwh = Math.min(req.powerKw * h, need); alloc.push({ start: s.start, end: s.end, kwh: r3(kwh), yen: s.yen }); cost += kwh * s.yen; need -= kwh; }
  return { slots: alloc, gridKwh: r3(alloc.reduce((a, b) => a + b.kwh, 0)), cost: r2(cost), shortfallKwh: r3(Math.max(0, need) * eff) };
}

/** 拠点の上限 siteKw の中での複数台の計画。出発の早い順（同じなら id 順）に貪欲に割り当てる。 */
export function planSite(reqs: readonly (Request & { id: string })[], tariff: Tariff, o: { siteKw: number; slotMin?: number }): { plans: Record<string, Plan>; peakKw: number } {
  if (!(Number.isFinite(o.siteKw) && o.siteKw > 0)) throw new RangeError('siteKw must be positive');
  const slotMin = o.slotMin ?? 30; const h = slotMin / 60;
  const ids = new Set<string>();
  for (const r of reqs) { if (ids.has(r.id)) throw new RangeError(`duplicate id: ${r.id}`); ids.add(r.id); }
  const usedKwh = new Map<number, number>(); // スロット開始 → 使った電力量
  const plans: Record<string, Plan> = {};
  for (const r of reqs.slice().sort((a, b) => ms(a.readyBy) - ms(b.readyBy) || (a.id < b.id ? -1 : 1))) {
    const slots = buildSlots(r.plugAt, r.readyBy, tariff, slotMin);
    const { plan, used } = fill(r, slots, (s) => (o.siteKw * h - (usedKwh.get(s.start) ?? 0)) / h, slotMin);
    for (const [start, kwh] of used) usedKwh.set(start, (usedKwh.get(start) ?? 0) + kwh);
    plans[r.id] = plan;
  }
  const peakKw = r3(Math.max(0, ...[...usedKwh.values()]) / h);
  return { plans, peakKw };
}
