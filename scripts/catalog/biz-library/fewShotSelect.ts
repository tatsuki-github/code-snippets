/**
 * プロンプトに入れる例（few-shot）の選び方: 質問に近く、互いに似すぎず、ラベルが偏らず、トークン予算に収まる例を選ぶ
 *
 * - 近さは埋め込みのコサイン類似度（embedding を渡したとき）か、文字 2-gram の類似度（日本語でも分かち書き不要）
 * - MMR（Maximal Marginal Relevance）で「質問への近さ」と「選んだ例との重なり」を lambda で釣り合わせる
 * - ラベル（分類の正解など）ごとの上限、必ず入れる例（pinned）、トークン予算（推定関数は差し替え可能）
 * - 選んだ例は質問に近い順か、遠い順（最後に一番近い例を置くと効きやすいモデルもある）で並べられる
 */

export interface Example<T = unknown> {
  id: string;
  input: string;
  output: string;
  label?: string;
  embedding?: number[];
  pinned?: boolean;
  meta?: T;
}

export interface SelectOptions {
  k: number;
  /** 1 に近いほど質問への近さを重視、0 に近いほど多様さを重視 */
  lambda?: number;
  maxPerLabel?: number;
  /** 例の合計トークン数の上限 */
  tokenBudget?: number;
  estimateTokens?: (text: string) => number;
  queryEmbedding?: number[];
  /** この類似度未満の例は使わない（無関係な例を入れない） */
  minSimilarity?: number;
  order?: 'most-similar-first' | 'most-similar-last';
}

const bigrams = (s: string) => {
  const t = s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
  const m = new Map<string, number>();
  const chars = [...t];
  if (chars.length === 1) m.set(chars[0]!, 1);
  for (let i = 0; i < chars.length - 1; i++) {
    const g = chars[i]! + chars[i + 1]!;
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
};

/** 文字 2-gram の頻度ベクトルのコサイン類似度（0〜1） */
export function textSimilarity(a: string, b: string): number {
  const x = bigrams(a);
  const y = bigrams(b);
  let dot = 0;
  for (const [g, n] of x) dot += n * (y.get(g) ?? 0);
  const norm = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((s, n) => s + n * n, 0));
  const d = norm(x) * norm(y);
  return d ? dot / d : 0;
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new RangeError('埋め込みの次元が違います');
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! ** 2;
    nb += b[i]! ** 2;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** 日本語は 1 文字 ≒ 1 トークン、英語は 4 文字 ≒ 1 トークンのおおまかな推定 */
export const roughTokens = (s: string) => {
  const cjk = (s.match(/[　-鿿＀-￯]/g) ?? []).length;
  return Math.ceil(cjk + (s.length - cjk) / 4);
};

export function selectExamples<T>(query: string, pool: Example<T>[], opts: SelectOptions): { selected: Example<T>[]; scores: Record<string, number>; tokens: number } {
  const { k, lambda = 0.7, maxPerLabel = Infinity, tokenBudget = Infinity, estimateTokens = roughTokens, minSimilarity = 0, order = 'most-similar-first' } = opts;
  const useEmb = !!opts.queryEmbedding && pool.every((e) => e.embedding);
  const sim = (e: Example<T>) => (useEmb ? cosine(opts.queryEmbedding!, e.embedding!) : textSimilarity(query, e.input));
  const pair = (a: Example<T>, b: Example<T>) => (useEmb ? cosine(a.embedding!, b.embedding!) : textSimilarity(a.input, b.input));
  const relevance = new Map(pool.map((e) => [e.id, sim(e)]));
  const cost = (e: Example<T>) => estimateTokens(`${e.input}\n${e.output}`);
  const selected: Example<T>[] = [];
  const perLabel = new Map<string, number>();
  let tokens = 0;
  const canTake = (e: Example<T>) => tokens + cost(e) <= tokenBudget && (e.label === undefined || (perLabel.get(e.label) ?? 0) < maxPerLabel);
  const take = (e: Example<T>) => {
    selected.push(e);
    tokens += cost(e);
    if (e.label !== undefined) perLabel.set(e.label, (perLabel.get(e.label) ?? 0) + 1);
  };
  for (const e of pool) if (e.pinned && selected.length < k && tokens + cost(e) <= tokenBudget) take(e);
  const candidates = pool.filter((e) => !e.pinned && relevance.get(e.id)! >= minSimilarity);
  while (selected.length < k) {
    let best: Example<T> | null = null;
    let bestScore = -Infinity;
    for (const e of candidates) {
      if (selected.includes(e) || !canTake(e)) continue;
      const redundancy = selected.length ? Math.max(...selected.map((s) => pair(e, s))) : 0;
      const score = lambda * relevance.get(e.id)! - (1 - lambda) * redundancy;
      if (score > bestScore || (score === bestScore && best && e.id < best.id)) [best, bestScore] = [e, score];
    }
    if (!best) break;
    take(best);
  }
  const sorted = [...selected].sort((a, b) => relevance.get(b.id)! - relevance.get(a.id)!);
  return { selected: order === 'most-similar-first' ? sorted : sorted.reverse(), scores: Object.fromEntries(relevance), tokens };
}

/** 選んだ例をプロンプトの文字列にする（XML タグで区切る） */
export function formatExamples(examples: Example[], { inputTag = 'input', outputTag = 'output' } = {}): string {
  const esc = (s: string) => s.replace(/</g, '&lt;');
  return examples.map((e, i) => `<example index="${i + 1}">\n<${inputTag}>${esc(e.input)}</${inputTag}>\n<${outputTag}>${esc(e.output)}</${outputTag}>\n</example>`).join('\n');
}
