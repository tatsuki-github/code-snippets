/**
 * 広告・API の予算ペーシング（日予算を 1 日のうちにならして使う）。
 * - expectedSpend: 1 日の時間帯ごとの配信量の重み（朝は少なく夜は多い、など）から、いまの時刻までに使っているはずの額
 * - pacingStatus: 実際の消化と期待の比（1.0 が計画どおり）と、使いすぎ／遅れ／順調の判定
 * - serveProbability: 比に応じた配信の確率（使いすぎなら (1/比) の sharpness 乗で絞り、遅れていれば 1）。乱数は呼び出し側が渡す（リクエスト ID のハッシュなら再現できる）
 * - withinPace: 消化が期待 + 先行してよい額を超えない硬い門（確率だけでは需要が多いと先行し続ける）
 * - canSpend: 日予算を超えない硬い上限（1 回の費用で超えるなら配信しない）
 * - dailyAllowance: 期間全体の予算と残り日数から、今日使ってよい額（昨日までの使い残しは均等に回す。1 日の上限は平均の maxMultiple 倍）
 * 金額は最小単位の整数（円・銭など）。時刻は 1 日の始まりからの分（0〜1440）。純粋関数。
 */
export type Status = 'under' | 'on_track' | 'over';

/** hourWeights は 24 個（0 時台〜23 時台）。省略は均等。重みの合計が 0 なら例外。 */
export function expectedSpend(dailyBudget: number, minutes: number, hourWeights?: readonly number[]): number {
  if (!Number.isSafeInteger(dailyBudget) || dailyBudget < 0) throw new RangeError('dailyBudget must be a non-negative integer');
  if (!(minutes >= 0 && minutes <= 1440)) throw new RangeError('minutes must be between 0 and 1440');
  const w = hourWeights ?? Array.from({ length: 24 }, () => 1);
  if (w.length !== 24 || w.some((x) => !(x >= 0) || !Number.isFinite(x))) throw new RangeError('hourWeights must be 24 non-negative numbers');
  const total = w.reduce((s, x) => s + x, 0);
  if (total === 0) throw new RangeError('hourWeights must not be all zero');
  let acc = 0;
  for (let h = 0; h < 24; h++) {
    const from = h * 60;
    if (minutes >= from + 60) acc += w[h]!;
    else { if (minutes > from) acc += (w[h]! * (minutes - from)) / 60; break; }
  }
  return Math.floor((dailyBudget * acc) / total + 1e-9);
}

/** 実績 ÷ 期待。期待が 0 の時間（日の始まり）は、使っていなければ 1、使っていれば Infinity。 */
export function paceRatio(spent: number, expected: number): number {
  if (!Number.isFinite(spent) || spent < 0 || !Number.isFinite(expected) || expected < 0) throw new RangeError('spent and expected must be non-negative');
  return expected === 0 ? (spent === 0 ? 1 : Infinity) : spent / expected;
}
export function pacingStatus(spent: number, expected: number, tolerance = 0.1): { ratio: number; status: Status } {
  if (!(tolerance >= 0 && tolerance < 1)) throw new RangeError('tolerance must be in [0, 1)');
  const ratio = paceRatio(spent, expected);
  return { ratio, status: ratio > 1 + tolerance ? 'over' : ratio < 1 - tolerance ? 'under' : 'on_track' };
}

/**
 * 配信する確率（0〜1）。計画どおり以下なら 1、使いすぎなら (1 / 比) の sharpness 乗で絞る。
 * 比に反比例（sharpness 1）だと、需要が予算よりずっと多いとき期待を大きく先行して使い切る（需要が 10 倍なら朝のうちに全額）。
 * 既定の 4 は先行を小さく抑える（比 2 で 1/16）。大きいほど計画にぴったりだが、配信が間欠的になる。minRate 未満には絞らない。
 */
export function serveProbability(ratio: number, o: { minRate?: number; sharpness?: number } = {}): number {
  const min = o.minRate ?? 0.05;
  const k = o.sharpness ?? 4;
  if (!(min >= 0 && min <= 1)) throw new RangeError('minRate must be in [0, 1]');
  if (!(k >= 1 && k <= 16)) throw new RangeError('sharpness must be between 1 and 16');
  if (Number.isNaN(ratio) || ratio < 0) throw new RangeError('ratio must be non-negative');
  if (ratio <= 1) return 1;
  return Math.max(min, ratio === Infinity ? 0 : (1 / ratio) ** k);
}

/**
 * 計画に対する硬い上限: 消化 + 今回の費用が、期待 + 先行してよい額（burst）以内なら配信してよい。
 * 確率で絞るだけでは、需要が予算よりずっと多いとき期待を先行し続ける。この門を併用すると、消化は期待 + burst を超えない。
 * burst は日予算の 1〜2% 程度（0 だと細かい配信が止まりやすい）。
 */
export function withinPace(spent: number, cost: number, expected: number, burst: number): boolean {
  for (const [n, name] of [[spent, 'spent'], [cost, 'cost'], [expected, 'expected'], [burst, 'burst']] as const) if (!Number.isFinite(n) || n < 0) throw new RangeError(`${name} must be a non-negative number`);
  return spent + cost <= expected + burst;
}

/** 日予算を超えない硬い上限。cost を足して dailyBudget を超えるなら false。overdeliveryPct で少しの超過（精算の誤差）を許す。 */
export function canSpend(spentToday: number, cost: number, dailyBudget: number, o: { overdeliveryPct?: number } = {}): boolean {
  for (const [n, name] of [[spentToday, 'spentToday'], [cost, 'cost'], [dailyBudget, 'dailyBudget']] as const) if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`${name} must be a non-negative integer`);
  const pct = o.overdeliveryPct ?? 0;
  if (!(pct >= 0 && pct <= 100)) throw new RangeError('overdeliveryPct must be between 0 and 100');
  return spentToday + cost <= Math.floor((dailyBudget * (100 + pct)) / 100);
}

/** 期間全体の予算から今日使ってよい額。残りの予算を残り日数（今日を含む）で均等に。上限は平均（総額 ÷ 全日数）の maxMultiple 倍。 */
export function dailyAllowance(o: { totalBudget: number; spentTotal: number; daysLeft: number; totalDays: number; maxMultiple?: number }): number {
  const { totalBudget, spentTotal, daysLeft, totalDays } = o;
  for (const [n, name] of [[totalBudget, 'totalBudget'], [spentTotal, 'spentTotal']] as const) if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`${name} must be a non-negative integer`);
  if (!Number.isInteger(daysLeft) || daysLeft < 1 || !Number.isInteger(totalDays) || totalDays < daysLeft) throw new RangeError('daysLeft must be between 1 and totalDays');
  const remaining = Math.max(0, totalBudget - spentTotal);
  const even = Math.floor(remaining / daysLeft);
  const cap = Math.floor(((totalBudget / totalDays) * (o.maxMultiple ?? 1.25)) + 1e-9);
  return Math.min(even, cap, remaining);
}
