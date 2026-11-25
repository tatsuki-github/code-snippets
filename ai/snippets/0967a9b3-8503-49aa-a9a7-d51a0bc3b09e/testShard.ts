// CI のテストを N 台へ分ける。過去の実行時間（JUnit XML などから）を使い、各台の合計時間がそろうように配る。
// - 長いものから順に、いま一番空いている台へ入れる（LPT 法。最適の 4/3 倍以内）
// - 記録の無い新しいファイルは、記録のあるファイルの中央値とみなす
// - 同じ入力なら同じ分け方（並び順・同点の扱いを固定）。CI の各台が別々に計算しても食い違わない

export type Durations = Record<string, number>; // ファイル → 秒

export class ShardError extends Error {}

export type ShardPlan = {
  shards: { files: string[]; seconds: number }[];
  estimatedWall: number;
  ideal: number;
  imbalance: number;
  unknown: string[];
};

export function planShards(files: string[], total: number, history: Durations = {}, opts: { defaultSeconds?: number } = {}): ShardPlan {
  if (!(Number.isInteger(total) && total >= 1)) throw new ShardError('台数は 1 以上の整数');
  const uniq = [...new Set(files)].sort();
  const known = uniq
    .map((f) => history[f])
    .filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0)
    .sort((a, b) => a - b);
  const median = known.length ? (known.length % 2 ? known[(known.length - 1) / 2]! : (known[known.length / 2 - 1]! + known[known.length / 2]!) / 2) : 1;
  const fallback = opts.defaultSeconds ?? median;
  const unknown: string[] = [];
  const items = uniq.map((f) => {
    const d = history[f];
    if (typeof d === 'number' && Number.isFinite(d) && d >= 0) return { f, d };
    unknown.push(f);
    return { f, d: fallback };
  });
  items.sort((a, b) => b.d - a.d || (a.f < b.f ? -1 : 1));
  const shards = Array.from({ length: total }, () => ({
    files: [] as string[],
    seconds: 0,
  }));
  for (const it of items) {
    let best = 0;
    for (let i = 1; i < total; i++) if (shards[i]!.seconds < shards[best]!.seconds - 1e-9) best = i;
    shards[best]!.files.push(it.f);
    shards[best]!.seconds += it.d;
  }
  for (const s of shards) {
    s.files.sort();
    s.seconds = Math.round(s.seconds * 1000) / 1000;
  }
  const sum = items.reduce((n, x) => n + x.d, 0);
  const estimatedWall = Math.max(...shards.map((s) => s.seconds));
  const ideal = Math.max(sum / total, items[0]?.d ?? 0);
  return {
    shards,
    estimatedWall,
    ideal: Math.round(ideal * 1000) / 1000,
    imbalance: ideal ? Math.round((estimatedWall / ideal) * 1000) / 1000 : 1,
    unknown,
  };
}

/** CI の i 台目（1 始まり。GitHub Actions の matrix・CircleCI の CIRCLE_NODE_INDEX+1 など）が受け持つファイル */
export function filesForShard(files: string[], index: number, total: number, history?: Durations) {
  if (!(Number.isInteger(index) && index >= 1 && index <= total)) throw new ShardError(`台の番号は 1〜${total}`);
  return planShards(files, total, history).shards[index - 1]!.files;
}

/**
 * JUnit XML から、ファイルごとの実行時間（秒）を足し上げる。
 * testcase の file 属性（vitest / jest-junit / pytest）が無ければ classname を使う。
 */
export function durationsFromJUnit(xml: string, opts: { useClassname?: boolean } = {}): Durations {
  const out: Durations = {};
  const re = /<testcase\b([^>]*)>/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const attrs = m[1]!;
    const get = (n: string) => new RegExp(`\\s${n}="([^"]*)"`).exec(attrs)?.[1];
    const file = get('file') ?? (opts.useClassname !== false ? get('classname') : undefined);
    const t = Number(get('time') ?? 0);
    if (!file || !Number.isFinite(t)) continue;
    const key = unescapeXml(file).replace(/\\/g, '/').replace(/^\.\//, '');
    out[key] = Math.round(((out[key] ?? 0) + t) * 1000) / 1000;
  }
  return out;
}

const unescapeXml = (s: string) => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, e: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e]!);

/** 前回の記録と今回の記録を混ぜる（急な変化に引きずられないよう重み付き平均。消えたファイルは落とす） */
export function mergeDurations(prev: Durations, latest: Durations, weight = 0.5): Durations {
  const out: Durations = {};
  for (const [f, d] of Object.entries(latest)) out[f] = f in prev ? Math.round((prev[f]! * (1 - weight) + d * weight) * 1000) / 1000 : d;
  return out;
}
