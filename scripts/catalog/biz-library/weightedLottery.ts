/**
 * 重み付き抽選（当選者の決定）。シード付きの乱数で、あとから同じ結果を再現・検証できる。
 * 非復元（同じ人は 1 回だけ当選）の複数当選に対応。賞品ごとの確率の検査（合計 100% など）も含む。外部ライブラリ不要。
 */
/** mulberry32（32bit のシード付き乱数。暗号用途ではない）。0 以上 1 未満 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296);
  };
}
/** 文字列（公開した抽選 ID・締切時刻など）から 32bit のシードを作る */
export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}

export type Entrant = { id: string; weight?: number };
/**
 * count 人を重みに比例した確率で選ぶ（非復元）。Efraimidis–Spirakis 法: 各人に u^(1/w) のキーを振り、大きい順に採る。
 * 同じ entrants・seed・count なら常に同じ結果。応募者の並び順にも依らない（id 順に整列してから抽選する）。
 */
export function drawWinners(entrants: Entrant[], count: number, rand: () => number): string[] {
  if (!Number.isInteger(count) || count < 0) throw new RangeError('count は 0 以上の整数にしてください');
  const ids = new Set<string>();
  const list = [...entrants].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const e of list) {
    if (ids.has(e.id)) throw new Error(`応募者が重複しています: ${e.id}`);
    ids.add(e.id);
    if (e.weight !== undefined && !(e.weight > 0 && Number.isFinite(e.weight))) throw new RangeError(`重みは正の数にしてください: ${e.id}`);
  }
  return list
    .map((e) => ({ id: e.id, key: Math.pow(rand(), 1 / (e.weight ?? 1)) }))
    .sort((a, b) => b.key - a.key || (a.id < b.id ? -1 : 1))
    .slice(0, count)
    .map((x) => x.id);
}

export type Prize = { name: string; probability: number };
/** 賞品ごとの確率で 1 回引く（ガチャ）。確率の合計が 1 になることを検査し、はずれは name を '' で渡す */
export function drawPrize(prizes: Prize[], rand: () => number): string {
  const total = prizes.reduce((s, p) => s + p.probability, 0);
  if (prizes.some((p) => !(p.probability >= 0)) || Math.abs(total - 1) > 1e-9) throw new RangeError(`確率の合計が 1 になっていません: ${total}`);
  let r = rand(), acc = 0;
  for (const p of prizes) {
    acc += p.probability;
    if (r < acc) return p.name;
  }
  return prizes[prizes.length - 1]!.name; // 浮動小数の誤差で届かなかったとき
}
