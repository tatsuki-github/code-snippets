/**
 * 広告・採用媒体の予算配分（媒体ごとに、使うほど効率が落ちる収穫逓減を考えて、決まった総予算を成果が最大になるように割り振る）。
 * - fitCurve: 媒体の履歴（出稿額と成果の組）から 成果 = c × 出稿額^β の曲線を当てはめる（対数の最小二乗）。β は 0〜1 の範囲に収める（収穫逓減）。
 *     点が 3 つ未満・出稿額の幅が狭いときは、β を既定値（0.7）に固定して c だけ求め、fallback = true で知らせる
 * - predict / marginalCpa: 出稿額に対する成果の予測と、あと 1 件増やすのに必要な追加の出稿額（限界の CPA）
 * - allocate: 下限を先に割り当て、残りを step ずつ「いちばん成果が増える媒体」へ（上限を超えない）。凹の曲線なので貪欲法で最適
 * - compareAllocation: 現状の配分との差と、予測される成果の増減
 * 金額は円、成果は件数（応募・コンバージョン）。曲線は過去の傾向からの目安で、期間・季節・競合で変わる。
 */
export type Curve = { c: number; beta: number; n: number; fallback: boolean; /** 当てはまりの良さ（0〜1。fallback のときは null）。 */ r2: number | null };
export type Point = { spend: number; conv: number };
export function fitCurve(points: readonly Point[], o: { defaultBeta?: number; minBeta?: number; maxBeta?: number } = {}): Curve {
  const dBeta = o.defaultBeta ?? 0.7, lo = o.minBeta ?? 0.2, hi = o.maxBeta ?? 1;
  if (!(lo > 0 && hi <= 1 && lo < hi) || !(dBeta >= lo && dBeta <= hi)) throw new RangeError('invalid beta bounds');
  for (const p of points) if (!Number.isFinite(p.spend) || !Number.isFinite(p.conv) || p.spend < 0 || p.conv < 0) throw new RangeError('spend and conv must be non-negative numbers');
  const pts = points.filter((p) => p.spend > 0 && p.conv > 0);
  const spreads = pts.length ? Math.max(...pts.map((p) => p.spend)) / Math.min(...pts.map((p) => p.spend)) : 1;
  const fixed = (beta: number): Curve => {
    const den = pts.reduce((s, p) => s + p.spend ** beta, 0);
    return { c: den > 0 ? pts.reduce((s, p) => s + p.conv, 0) / den : 0, beta, n: pts.length, fallback: true, r2: null };
  };
  if (pts.length < 3 || spreads < 1.2) return fixed(dBeta);
  const x = pts.map((p) => Math.log(p.spend)), y = pts.map((p) => Math.log(p.conv));
  const mx = x.reduce((a, b) => a + b, 0) / x.length, my = y.reduce((a, b) => a + b, 0) / y.length;
  const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0), sxy = x.reduce((s, v, i) => s + (v - mx) * (y[i]! - my), 0);
  const beta = Math.min(hi, Math.max(lo, sxy / sxx));
  const lc = my - beta * mx;
  const ssTot = y.reduce((s, v) => s + (v - my) ** 2, 0), ssRes = y.reduce((s, v, i) => s + (v - (lc + beta * x[i]!)) ** 2, 0);
  return { c: Math.exp(lc), beta, n: pts.length, fallback: false, r2: ssTot === 0 ? 1 : Math.round((1 - ssRes / ssTot) * 10000) / 10000 };
}
export const predict = (k: Pick<Curve, 'c' | 'beta'>, spend: number): number => { if (!(spend >= 0)) throw new RangeError('spend must be non-negative'); return k.c * spend ** k.beta; };
/** その出稿額の付近で、あと 1 件増やすのに必要な追加の出稿額（円）。出稿額が 0 のときは null。 */
export function marginalCpa(k: Pick<Curve, 'c' | 'beta'>, spend: number): number | null {
  if (!(spend > 0) || !(k.c > 0)) return null;
  return Math.round(1 / (k.c * k.beta * spend ** (k.beta - 1)));
}

export type Channel = { id: string; curve: Pick<Curve, 'c' | 'beta'>; min?: number; max?: number };
export function allocate(channels: readonly Channel[], total: number, o: { step?: number } = {}): { allocation: Record<string, number>; expectedConv: number; marginalCpa: Record<string, number | null> } {
  const step = o.step ?? 10_000;
  if (!(total >= 0) || !Number.isFinite(total)) throw new RangeError('total must be non-negative');
  if (!(step > 0)) throw new RangeError('step must be positive');
  if (new Set(channels.map((c) => c.id)).size !== channels.length) throw new RangeError('duplicate channel id');
  const alloc: Record<string, number> = Object.create(null);
  let left = total;
  for (const c of channels) {
    const mn = c.min ?? 0, mx = c.max ?? Infinity;
    if (mn < 0 || mx < mn) throw new RangeError(`invalid min/max: ${c.id}`);
    alloc[c.id] = mn; left -= mn;
  }
  if (left < -1e-9) throw new RangeError('minimums exceed the total budget');
  while (left > 1e-9) {
    const chunk = Math.min(step, left);
    let best: Channel | null = null, bestGain = -1;
    for (const c of channels) {
      if (alloc[c.id]! + chunk > (c.max ?? Infinity) + 1e-9) continue;
      const gain = predict(c.curve, alloc[c.id]! + chunk) - predict(c.curve, alloc[c.id]!);
      if (gain > bestGain + 1e-12) { best = c; bestGain = gain; }
    }
    if (!best) break; // 上限に達して配れない
    alloc[best.id] = alloc[best.id]! + chunk; left -= chunk;
  }
  const expected = channels.reduce((s, c) => s + predict(c.curve, alloc[c.id]!), 0);
  return { allocation: alloc, expectedConv: Math.round(expected * 100) / 100, marginalCpa: Object.fromEntries(channels.map((c) => [c.id, marginalCpa(c.curve, alloc[c.id]!)])) };
}
export function compareAllocation(channels: readonly Channel[], current: Readonly<Record<string, number>>, proposed: Readonly<Record<string, number>>): { changes: { id: string; from: number; to: number; diff: number }[]; currentConv: number; proposedConv: number; upliftPct: number | null } {
  const conv = (a: Readonly<Record<string, number>>) => channels.reduce((s, c) => s + predict(c.curve, a[c.id] ?? 0), 0);
  const cc = conv(current), pc = conv(proposed);
  return { changes: channels.map((c) => ({ id: c.id, from: current[c.id] ?? 0, to: proposed[c.id] ?? 0, diff: (proposed[c.id] ?? 0) - (current[c.id] ?? 0) })).filter((x) => x.diff !== 0), currentConv: Math.round(cc * 100) / 100, proposedConv: Math.round(pc * 100) / 100, upliftPct: cc > 0 ? Math.round(((pc - cc) / cc) * 1000) / 10 : null };
}
