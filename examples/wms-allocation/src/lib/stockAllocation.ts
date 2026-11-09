/**
 * 倉庫の在庫引当（WMS）。出荷指示の明細ごとに、引き当てるロットを決める純粋関数。
 * - 先入れ先出し: 賞味期限の早い順（FEFO）または入荷の古い順（FIFO）。同じ順位は入荷日・ロケーション・ロット ID で決める（毎回同じ結果）
 * - 納品期限: 出荷先が求める残りの日数（例: 賞味期限まで 60 日以上）に満たないロットは使わない。期限切れは常に使わない
 * - 日付の逆転防止: 同じ出荷先へ、前回出荷した賞味期限より古いロットを出さない（小売の受け入れで拒否される）
 * - 明細は渡した順に引き当て、同じロットを取り合う場合は先の明細が優先。足りなければ不足数を返す
 * 日付は 'YYYY-MM-DD'。在庫の数（qty）は引当可能数（在庫 − 引当済み）を渡す。
 */
export type Lot = { lotId: string; sku: string; qty: number; location: string; receivedOn: string; expiresOn?: string | null };
export type Line = { lineId: string; sku: string; qty: number; minRemainingDays?: number; notOlderThan?: string | null };
export type AllocationPolicy = { strategy?: 'FEFO' | 'FIFO'; today: string; avoidSplit?: boolean };
export type Allocation = { lineId: string; lotId: string; location: string; qty: number; expiresOn: string | null };
export type Shortage = { lineId: string; sku: string; requested: number; allocated: number; short: number; excluded: { lotId: string; reason: 'expired' | 'shelf_life' | 'older_than_last'; qty: number }[] };

const DAY = 86_400_000;
const dayNum = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
};

/** ロケーションの自然な順（A-2-10 は A-10-1 より前）。ピッキングの巡回順に使う。 */
export function compareLocation(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
}

export function allocate(lots: readonly Lot[], lines: readonly Line[], p: AllocationPolicy): { allocations: Allocation[]; shortages: Shortage[] } {
  const today = dayNum(p.today);
  const seen = new Set<string>();
  for (const l of lots) {
    if (seen.has(l.lotId)) throw new RangeError(`duplicate lotId: ${l.lotId}`);
    seen.add(l.lotId);
    if (!Number.isSafeInteger(l.qty) || l.qty < 0) throw new RangeError(`invalid qty for lot ${l.lotId}`);
    dayNum(l.receivedOn);
    if (l.expiresOn) dayNum(l.expiresOn);
  }
  const left = new Map(lots.map((l) => [l.lotId, l.qty]));
  const order = (a: Lot, b: Lot) => {
    if (p.strategy !== 'FIFO') {
      const ea = a.expiresOn ? dayNum(a.expiresOn) : Infinity, eb = b.expiresOn ? dayNum(b.expiresOn) : Infinity; // 期限なしは最後
      if (ea !== eb) return ea - eb;
    }
    return dayNum(a.receivedOn) - dayNum(b.receivedOn) || compareLocation(a.location, b.location) || (a.lotId < b.lotId ? -1 : a.lotId > b.lotId ? 1 : 0);
  };
  const allocations: Allocation[] = [];
  const shortages: Shortage[] = [];
  for (const line of lines) {
    if (!Number.isSafeInteger(line.qty) || line.qty < 1) throw new RangeError(`invalid qty for line ${line.lineId}`);
    const excluded: Shortage['excluded'] = [];
    // 除外の報告も引当と同じ順に並べる(渡したロットの順に左右されず、毎回同じ結果にする)
    const usable = lots.filter((l) => l.sku === line.sku).sort(order).filter((l) => {
      if ((left.get(l.lotId) ?? 0) <= 0) return false;
      const qty = left.get(l.lotId)!;
      if (l.expiresOn) {
        const e = dayNum(l.expiresOn);
        if (e < today) return excluded.push({ lotId: l.lotId, reason: 'expired', qty }), false;
        if (line.minRemainingDays !== undefined && e - today < line.minRemainingDays) return excluded.push({ lotId: l.lotId, reason: 'shelf_life', qty }), false;
        if (line.notOlderThan && e < dayNum(line.notOlderThan)) return excluded.push({ lotId: l.lotId, reason: 'older_than_last', qty }), false;
      }
      return true;
    });
    // avoidSplit: 1 ロットで足りるなら、そのうち最も順位の高いロットだけを使う（ピッキングの手間と、同じ箱に複数の期限が混ざるのを避ける）
    const single = p.avoidSplit ? usable.find((l) => left.get(l.lotId)! >= line.qty) : undefined;
    let need = line.qty;
    for (const l of single ? [single] : usable) {
      if (need === 0) break;
      const take = Math.min(need, left.get(l.lotId)!);
      left.set(l.lotId, left.get(l.lotId)! - take);
      allocations.push({ lineId: line.lineId, lotId: l.lotId, location: l.location, qty: take, expiresOn: l.expiresOn ?? null });
      need -= take;
    }
    if (need > 0) shortages.push({ lineId: line.lineId, sku: line.sku, requested: line.qty, allocated: line.qty - need, short: need, excluded });
  }
  return { allocations, shortages };
}

/**
 * 納品期限（1/3 ルールなど）から「賞味期限まで最低何日残っているべきか」を求める。
 * 製造日から賞味期限までの日数 × (1 − ratio) を切り上げ。ratio = 1/3 なら残り 2/3 以上。
 */
export function minRemainingDaysFor(shelfLifeDays: number, ratio = 1 / 3): number {
  if (!Number.isInteger(shelfLifeDays) || shelfLifeDays < 1) throw new RangeError('shelfLifeDays must be a positive integer');
  if (!(ratio > 0 && ratio <= 1)) throw new RangeError('ratio must be in (0, 1]');
  return Math.ceil(shelfLifeDays * (1 - ratio) - 1e-9);
}
