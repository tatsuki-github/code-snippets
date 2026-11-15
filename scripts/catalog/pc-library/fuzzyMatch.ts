// あいまい一致: 編集距離・Jaro-Winkler・日本語を含む名寄せ用の正規化・候補の検索・似たものどうしのグループ化。

const cps = (s: string): string[] => Array.from(s); // サロゲートペア（𠮷・絵文字）を 1 文字として数える

/** レーベンシュタイン距離（挿入・削除・置換が各 1）。maxDistance を超えると、早めに打ち切って maxDistance + 1 を返す。 */
export const levenshtein = (a: string, b: string, { maxDistance = Infinity }: { maxDistance?: number } = {}): number => {
  let x = cps(a);
  let y = cps(b);
  if (x.length < y.length) [x, y] = [y, x];
  if (x.length - y.length > maxDistance) return maxDistance + 1;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= y.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDistance) return maxDistance + 1;
    prev = cur;
  }
  return prev[y.length]!;
};
/** 隣り合う 2 文字の入れ替えも 1 とする編集距離（Optimal String Alignment）。タイプミスの検出向け。 */
export const damerauLevenshtein = (a: string, b: string): number => {
  const x = cps(a);
  const y = cps(b);
  const d: number[][] = Array.from({ length: x.length + 1 }, (_, i) => [i, ...new Array<number>(y.length).fill(0)]);
  for (let j = 0; j <= y.length; j++) d[0]![j] = j;
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[x.length]![y.length]!;
};
/** Jaro 類似度（0〜1）。 */
export const jaro = (a: string, b: string): number => {
  const x = cps(a);
  const y = cps(b);
  if (x.length === 0 && y.length === 0) return 1;
  if (x.length === 0 || y.length === 0) return 0;
  const range = Math.max(0, Math.floor(Math.max(x.length, y.length) / 2) - 1);
  const mx = new Array<boolean>(x.length).fill(false);
  const my = new Array<boolean>(y.length).fill(false);
  let m = 0;
  for (let i = 0; i < x.length; i++) {
    for (let j = Math.max(0, i - range); j <= Math.min(y.length - 1, i + range); j++) {
      if (!my[j] && x[i] === y[j]) {
        mx[i] = my[j] = true;
        m++;
        break;
      }
    }
  }
  if (m === 0) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < x.length; i++) {
    if (!mx[i]) continue;
    while (!my[k]) k++;
    if (x[i] !== y[k]) t++;
    k++;
  }
  return (m / x.length + m / y.length + (m - t / 2) / m) / 3;
};
/** Jaro-Winkler 類似度（先頭の一致に重みを付ける。人名・社名向け）。 */
export const jaroWinkler = (a: string, b: string, { prefixScale = 0.1, boostThreshold = 0.7 }: { prefixScale?: number; boostThreshold?: number } = {}): number => {
  const j = jaro(a, b);
  if (j < boostThreshold) return j;
  const x = cps(a);
  const y = cps(b);
  let l = 0;
  while (l < Math.min(4, x.length, y.length) && x[l] === y[l]) l++;
  return j + l * prefixScale * (1 - j);
};

export interface NormalizeOptions {
  /** カタカナをひらがなにそろえる（既定 true）。 */
  kana?: boolean;
  /** 空白・記号を取り除く（既定 true）。 */
  stripPunctuation?: boolean;
  /** 取り除く語（法人格など。例: ['株式会社', '有限会社', 'co.,ltd']）。正規化後の形で比べる。 */
  stripWords?: string[];
}
const KATAKANA = /[ァ-ヶ]/g;
/** 名寄せ用の正規化: NFKC（全角英数・半角カナ・㈱ などを統一）・小文字・カタカナ→ひらがな・長音と空白・記号の除去・法人格の除去。 */
export const normalizeForMatch = (s: string, { kana = true, stripPunctuation = true, stripWords = [] }: NormalizeOptions = {}): string => {
  let t = s.normalize('NFKC').toLowerCase();
  for (const w of stripWords) {
    const nw = w.normalize('NFKC').toLowerCase();
    if (nw) t = t.split(nw).join('');
  }
  if (kana) t = t.replace(KATAKANA, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  if (stripPunctuation) t = t.replace(/[\s\p{P}\p{S}ー]+/gu, '');
  return t.normalize('NFC');
};
/** 0〜1 の類似度（正規化したうえで、1 − 編集距離 / 長いほうの長さ）。両方が空なら 1。 */
export const similarity = (a: string, b: string, options?: NormalizeOptions): number => {
  const x = normalizeForMatch(a, options);
  const y = normalizeForMatch(b, options);
  const n = Math.max(cps(x).length, cps(y).length);
  return n === 0 ? 1 : 1 - levenshtein(x, y) / n;
};

export interface MatchOptions extends NormalizeOptions {
  /** 返す件数の上限（既定 5）。 */
  limit?: number;
  /** この類似度（0〜1）未満は返さない（既定 0.7）。 */
  threshold?: number;
  /** 類似度の計算方法。'levenshtein'（既定）か 'jaroWinkler'。 */
  method?: 'levenshtein' | 'jaroWinkler';
}
export interface Match<T> {
  item: T;
  score: number;
  index: number;
}
const scorer = (method: 'levenshtein' | 'jaroWinkler' | undefined) =>
  method === 'jaroWinkler'
    ? (x: string, y: string) => jaroWinkler(x, y)
    : (x: string, y: string) => {
        const n = Math.max(cps(x).length, cps(y).length);
        return n === 0 ? 1 : 1 - levenshtein(x, y) / n;
      };
/** 候補の中から、近い順に探す。同じ点数なら元の順序。key で、オブジェクトの配列のどの文字列を比べるかを指定する。 */
export const bestMatches = <T>(query: string, candidates: T[], { key = (c: T) => String(c), limit = 5, threshold = 0.7, method, ...norm }: MatchOptions & { key?: (c: T) => string } = {}): Match<T>[] => {
  const q = normalizeForMatch(query, norm);
  const score = scorer(method);
  return candidates
    .map((item, index) => ({ item, index, score: score(q, normalizeForMatch(key(item), norm)) }))
    .filter((m) => m.score >= threshold)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit);
};
/**
 * 似たものどうしをグループにする（A≈B かつ B≈C なら 3 つで 1 グループ）。長さが離れすぎているものは比べず、比べるときも打ち切りで速くしている。
 * 件数の 2 乗の比較になるので、maxItems（既定 5000）を超えたら例外にする。大きなデータは先に先頭の文字などで分けてから使うこと。
 */
export const groupSimilar = <T>(items: T[], { key = (c: T) => String(c), threshold = 0.85, maxItems = 5000, ...norm }: { key?: (c: T) => string; threshold?: number; maxItems?: number } & NormalizeOptions = {}): T[][] => {
  if (items.length > maxItems) throw new RangeError(`件数が多すぎます（${items.length} 件 > ${maxItems} 件）。先に分けてから使ってください`);
  const keys = items.map((it) => normalizeForMatch(key(it), norm));
  const lens = keys.map((k) => cps(k).length);
  const parent = items.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const n = Math.max(lens[i]!, lens[j]!);
      const maxDist = Math.floor((1 - threshold) * n + 1e-9);
      if (Math.abs(lens[i]! - lens[j]!) > maxDist) continue; // 長さの差だけで届かない
      if (levenshtein(keys[i]!, keys[j]!, { maxDistance: maxDist }) <= maxDist) parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, T[]>();
  items.forEach((it, i) => (groups.get(find(i)) ?? groups.set(find(i), []).get(find(i))!).push(it));
  return [...groups.values()];
};
