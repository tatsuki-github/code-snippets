/**
 * 突合（自社の台帳と、決済会社・銀行・取引先の明細の照合）と、合算入金の組み合わせ探し。
 * - reconcile: キー（決済 ID・伝票番号）で 1 対 1 に突合し、金額の差（許容額つき）・片方にしかないもの・同じキーの重複を分けて返す。
 *   キーが無い／違うものは、金額と日付（±windowDays）で候補を探す（fuzzy）。同じ「グループ」（注文番号など）が両側にあって件数が違えば二重請求の疑いとして出す
 * - findCombination: 入金額に合う請求の組み合わせ（まとめて 1 回で振り込まれた消込）。件数が多いと組み合わせが爆発するので上限つき。複数あれば ambiguous
 * 金額は円などの整数（返金はマイナス）。日付は 'YYYY-MM-DD'。結果の並びは入力の順に左右されない。
 */
export type Rec = { id: string; /** 突合のキー（決済 ID など）。無ければ fuzzy でだけ探す */ key?: string; amount: number; date?: string; /** 注文番号など。同じグループの件数が両側で違うと二重請求の疑い */ group?: string };
export type Pair = { ours: Rec; theirs: Rec; diff: number; how: 'key' | 'fuzzy' };
export type GroupMismatch = { group: string; ours: number; theirs: number; oursAmount: number; theirsAmount: number };
export type ReconcileResult = {
  matched: Pair[];
  /** キーは一致したが金額が許容を超えて違う */
  mismatched: Pair[];
  onlyOurs: Rec[];
  onlyTheirs: Rec[];
  /** 同じキーが同じ側に 2 件以上 */
  duplicates: { side: 'ours' | 'theirs'; key: string; records: Rec[]; /** 反対側にある同じキーの記録（あれば） */ others: Rec[] }[];
  groupMismatches: GroupMismatch[];
  totals: { ours: number; theirs: number; diff: number };
};

const DAY = 86_400_000;
function dayNum(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
}
const byId = (a: Rec, b: Rec) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
function check(rs: readonly Rec[], side: string): void {
  const ids = new Set<string>();
  for (const r of rs) {
    if (!Number.isSafeInteger(r.amount)) throw new RangeError(`${side}: amount must be an integer: ${r.id}`);
    if (ids.has(r.id)) throw new RangeError(`${side}: duplicate id: ${r.id}`);
    ids.add(r.id);
    if (r.date !== undefined) dayNum(r.date);
  }
}

export function reconcile(ours: readonly Rec[], theirs: readonly Rec[], o: { tolerance?: number; fuzzy?: boolean; windowDays?: number } = {}): ReconcileResult {
  const tol = o.tolerance ?? 0;
  if (!Number.isInteger(tol) || tol < 0) throw new RangeError('tolerance must be a non-negative integer');
  check(ours, 'ours'); check(theirs, 'theirs');
  const A = [...ours].sort(byId);
  const B = [...theirs].sort(byId);
  const res: ReconcileResult = { matched: [], mismatched: [], onlyOurs: [], onlyTheirs: [], duplicates: [], groupMismatches: [], totals: { ours: 0, theirs: 0, diff: 0 } };

  // 同じキーが同じ側に複数 → 重複。突合の対象から外して報告する（どれを採るかを勝手に決めない）
  const split = (rs: Rec[], side: 'ours' | 'theirs') => {
    const map = new Map<string, Rec[]>();
    for (const r of rs) if (r.key !== undefined) (map.get(r.key) ?? map.set(r.key, []).get(r.key)!).push(r);
    const dupKeys = new Set<string>();
    for (const [key, list] of map) if (list.length > 1) { dupKeys.add(key); res.duplicates.push({ side, key, records: list, others: [] }); }
    return { map, dupKeys };
  };
  const sa = split(A, 'ours');
  const sb = split(B, 'theirs');
  res.duplicates.sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : x.side < y.side ? -1 : 1));

  const usedA = new Set<string>();
  const usedB = new Set<string>();
  for (const a of A) {
    if (a.key === undefined || sa.dupKeys.has(a.key)) continue;
    const bs = sb.map.get(a.key);
    if (!bs || sb.dupKeys.has(a.key)) continue;
    const b = bs[0]!;
    usedA.add(a.id); usedB.add(b.id);
    const pair: Pair = { ours: a, theirs: b, diff: b.amount - a.amount, how: 'key' };
    (Math.abs(pair.diff) <= tol ? res.matched : res.mismatched).push(pair);
  }
  // 重複したキーの記録は「未突合」とは別に報告済み。片方の側にしか無いキーの重複も同様
  // 重複を報告した側と、反対側の同じキーの記録は「片方だけ」とは数えない（重複の報告に含める）
  for (const d of res.duplicates) {
    for (const r of d.records) (d.side === 'ours' ? usedA : usedB).add(r.id);
    d.others = ((d.side === 'ours' ? sb : sa).map.get(d.key) ?? []);
    for (const r of d.others) (d.side === 'ours' ? usedB : usedA).add(r.id);
  }

  if (o.fuzzy) {
    const win = o.windowDays ?? 0;
    if (!Number.isInteger(win) || win < 0) throw new RangeError('windowDays must be a non-negative integer');
    for (const a of A) {
      if (usedA.has(a.id) || a.key !== undefined && sb.map.has(a.key)) continue;
      let best: Rec | null = null;
      let bestGap = Infinity;
      for (const b of B) {
        if (usedB.has(b.id) || b.amount !== a.amount) continue;
        // 日付が両方あれば窓の中だけ。片方にしか無ければ比べられないので組まない。どちらも無ければ金額だけで組む
        if ((a.date === undefined) !== (b.date === undefined)) continue;
        const gap = a.date && b.date ? Math.abs(dayNum(a.date) - dayNum(b.date)) : 0;
        if (gap > win) continue;
        if (gap < bestGap) { best = b; bestGap = gap; }
      }
      if (best) { usedA.add(a.id); usedB.add(best.id); res.matched.push({ ours: a, theirs: best, diff: 0, how: 'fuzzy' }); }
    }
  }
  res.onlyOurs = A.filter((r) => !usedA.has(r.id));
  res.onlyTheirs = B.filter((r) => !usedB.has(r.id));

  const groups = new Map<string, { ours: number; theirs: number; oursAmount: number; theirsAmount: number }>();
  for (const [rs, side] of [[A, 'ours'], [B, 'theirs']] as const) for (const r of rs) {
    if (r.group === undefined) continue;
    const g = groups.get(r.group) ?? { ours: 0, theirs: 0, oursAmount: 0, theirsAmount: 0 };
    g[side]++; g[side === 'ours' ? 'oursAmount' : 'theirsAmount'] += r.amount;
    groups.set(r.group, g);
  }
  // 片方にしか無い注文は「片方だけ」で報告済み。両方にあって件数が違うものを二重請求の疑いとして出す
  for (const [group, g] of [...groups].sort((x, y) => (x[0] < y[0] ? -1 : 1))) if (g.ours > 0 && g.theirs > 0 && g.ours !== g.theirs) res.groupMismatches.push({ group, ...g });
  const sum = (rs: Rec[]) => rs.reduce((s, r) => s + r.amount, 0);
  res.totals = { ours: sum(A), theirs: sum(B), diff: sum(B) - sum(A) };
  const order = (p: Pair, q: Pair) => byId(p.ours, q.ours);
  res.matched.sort(order); res.mismatched.sort(order);
  return res;
}

/**
 * 入金額 target になる請求の組み合わせ。正の整数のみ。items は 24 件まで（超えたら例外。先に日付・取引先で絞る）。
 * 見つけた組み合わせは最大 limit 件（既定 2）。2 件以上あれば ambiguous（人が選ぶ）。件数の少ない組み合わせを先に返す。
 */
export function findCombination(target: number, items: readonly { id: string; amount: number }[], o: { limit?: number } = {}): { combos: string[][]; ambiguous: boolean } {
  if (!Number.isSafeInteger(target) || target <= 0) throw new RangeError('target must be a positive integer');
  if (items.length > 24) throw new RangeError('too many items (max 24)');
  const ids = new Set<string>();
  for (const it of items) {
    if (!Number.isSafeInteger(it.amount) || it.amount <= 0) throw new RangeError(`amount must be a positive integer: ${it.id}`);
    if (ids.has(it.id)) throw new RangeError(`duplicate id: ${it.id}`);
    ids.add(it.id);
  }
  const limit = o.limit ?? 2;
  const sorted = [...items].sort((a, b) => b.amount - a.amount || byId(a as Rec, b as Rec));
  const suffix: number[] = new Array(sorted.length + 1).fill(0);
  for (let i = sorted.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1]! + sorted[i]!.amount;
  const found: string[][] = [];
  const pick: string[] = [];
  const dfs = (i: number, left: number) => {
    if (left === 0) { found.push([...pick].sort()); return; }
    if (i >= sorted.length || left < 0 || suffix[i]! < left) return;
    pick.push(sorted[i]!.id);
    dfs(i + 1, left - sorted[i]!.amount);
    pick.pop();
    dfs(i + 1, left);
  };
  dfs(0, target);
  // limit を決めてから打ち切ると並びが入力順に左右されるので、全部集めてから並べる（24 件までなので現実的）
  found.sort((x, y) => x.length - y.length || (x.join() < y.join() ? -1 : x.join() > y.join() ? 1 : 0));
  const combos = found.slice(0, limit);
  return { combos, ambiguous: found.length > 1 };
}
