// LLM に渡す長いテキストの扱い: トークン数の概算・予算に収まる切り詰め・長文の分割要約（map-reduce）。LLM の呼び出しは関数で渡す（どのプロバイダーでも使える）。

/**
 * トークン数の概算（トークナイザーなしの経験則）。英数字は約 4 文字 / トークン、日本語・中国語の文字は約 1.2 トークン / 字、記号・空白・絵文字はそれぞれ約 1。
 * 実際の値とは ±30% 程度ずれるので、上限ぎりぎりに使わず、余裕（safety）を持たせる。正確な値は API のトークン数計算を使うこと。
 */
export const estimateTokens = (text: string): number => {
  let ascii = 0;
  let cjk = 0;
  let other = 0;
  let inWord = false;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if ((cp >= 0x30 && cp <= 0x39) || (cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a) || cp === 0x5f || (cp >= 0xc0 && cp <= 0x24f)) {
      ascii++;
      inWord = true;
      continue;
    }
    if (inWord) {
      inWord = false;
    }
    if ((cp >= 0x3040 && cp <= 0x30ff) || (cp >= 0x3400 && cp <= 0x9fff) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xff66 && cp <= 0xff9f) || (cp >= 0xac00 && cp <= 0xd7a3) || cp >= 0x20000) cjk++;
    else if (cp === 0x20 || cp === 0x0a || cp === 0x09 || cp === 0x0d) other += 0.25; // 空白は単語に付くことが多い
    else other += 1;
  }
  return Math.ceil(ascii / 4 + cjk * 1.2 + other);
};

/** 概算のトークン数が maxTokens に収まるように、末尾を切る（コードポイントの途中では切らず、行や語の区切りを優先する）。切ったときは marker を付ける。 */
export const truncateToTokens = (text: string, maxTokens: number, { marker = '…（以下省略）', from = 'end' }: { marker?: string; from?: 'end' | 'start' } = {}): string => {
  if (!(maxTokens > 0)) return '';
  if (estimateTokens(text) <= maxTokens) return text;
  const chars = Array.from(text);
  const room = Math.max(0, maxTokens - estimateTokens(marker));
  // 二分探索で、収まる最大の長さを求める
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const piece = from === 'end' ? chars.slice(0, mid).join('') : chars.slice(chars.length - mid).join('');
    if (estimateTokens(piece) <= room) lo = mid;
    else hi = mid - 1;
  }
  let piece = from === 'end' ? chars.slice(0, lo).join('') : chars.slice(chars.length - lo).join('');
  const cut = from === 'end' ? Math.max(piece.lastIndexOf('\n'), piece.lastIndexOf('。'), piece.lastIndexOf('. ')) : piece.indexOf('\n');
  if (from === 'end' && cut > piece.length * 0.8) piece = piece.slice(0, cut + 1);
  if (from === 'start' && cut >= 0 && cut < piece.length * 0.2) piece = piece.slice(cut + 1);
  return from === 'end' ? piece + marker : marker + piece;
};

/** 段落・行・文の区切りを優先して、各ブロックが maxTokens（概算）以下になるように分ける。区切りが見つからないほど長い塊は、文字数で割る。overlapTokens だけ前のブロックの末尾を重ねる。 */
export const splitByTokens = (text: string, maxTokens: number, { overlapTokens = 0 }: { overlapTokens?: number } = {}): string[] => {
  if (!(maxTokens >= 1)) throw new RangeError('maxTokens は 1 以上にしてください');
  if (overlapTokens < 0 || overlapTokens >= maxTokens) throw new RangeError('overlapTokens は 0 以上 maxTokens 未満にしてください');
  const units: string[] = [];
  const pieces = (s: string, seps: RegExp[]): string[] => {
    if (estimateTokens(s) <= maxTokens) return [s];
    const [sep, ...rest] = seps;
    if (!sep) {
      const chars = Array.from(s);
      const out: string[] = [];
      let cur = '';
      for (const c of chars) {
        if (cur && estimateTokens(cur + c) > maxTokens) {
          out.push(cur);
          cur = '';
        }
        cur += c;
      }
      return cur ? [...out, cur] : out;
    }
    return s.split(sep).flatMap((p) => pieces(p, rest));
  };
  // 区切り（\n\n・\n・文末）を残したまま分ける
  for (const p of pieces(text, [/(?<=\n\n)/, /(?<=\n)/, /(?<=[。！？!?]|\. )/])) if (p !== '') units.push(p);
  const blocks: string[] = [];
  let cur = '';
  for (const u of units) {
    if (cur && estimateTokens(cur + u) > maxTokens) {
      blocks.push(cur);
      const tail = overlapTokens > 0 ? truncateToTokens(cur, overlapTokens, { marker: '', from: 'start' }) : '';
      cur = tail;
      if (cur && estimateTokens(cur + u) > maxTokens) cur = '';
    }
    cur += u;
  }
  if (cur.trim() !== '' || blocks.length === 0) blocks.push(cur);
  return blocks;
};

export type LlmFn = (prompt: string, options: { signal?: AbortSignal; stage: 'map' | 'reduce'; depth: number; index: number }) => Promise<string>;
export interface SummarizeOptions {
  /** 1 回の呼び出しに渡す本文の上限（概算のトークン）。既定 3000。プロンプトの文言と出力のぶんは別に見込む。 */
  chunkTokens?: number;
  /** 同時に呼ぶ数（既定 3）。 */
  concurrency?: number;
  /** 各ブロックの要約を作るプロンプト。{text} に本文が入る。 */
  mapPrompt?: string;
  /** 要約をまとめるプロンプト。{text} に、それまでの要約をつなげたものが入る。 */
  reducePrompt?: string;
  /** まとめの段数の上限（既定 6）。要約が縮まなければ打ち切る。 */
  maxDepth?: number;
  signal?: AbortSignal;
  /** 進み具合の通知。 */
  onProgress?: (p: { stage: 'map' | 'reduce'; depth: number; done: number; total: number }) => void;
}
export class SummarizeError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SummarizeError';
  }
}
const DEFAULT_MAP = '次の文章を、重要な事実・数値・固有名詞・結論を落とさずに簡潔に要約してください。\n\n{text}';
const DEFAULT_REDUCE = '次は、長い文章を分けて作った部分ごとの要約です。重複をまとめ、全体を 1 つの要約にしてください。\n\n{text}';
const fill = (tpl: string, text: string) => (tpl.includes('{text}') ? tpl.replace('{text}', () => text) : `${tpl}\n\n${text}`); // $ を含む本文でも置換記号として扱わない
/**
 * 長い文章を、(1) ブロックに分けて並列に要約し（map）、(2) 要約をつなげて 1 回の呼び出しに収まるまで繰り返しまとめる（reduce）。
 * 順序は保たれる。LLM の失敗は SummarizeError（どの段階のどのブロックか）。signal で中断できる。
 */
export const summarizeLong = async (text: string, llm: LlmFn, { chunkTokens = 3000, concurrency = 3, mapPrompt = DEFAULT_MAP, reducePrompt = DEFAULT_REDUCE, maxDepth = 6, signal, onProgress }: SummarizeOptions = {}): Promise<string> => {
  if (text.trim() === '') return '';
  const runAll = async (inputs: string[], stage: 'map' | 'reduce', depth: number, tpl: string): Promise<string[]> => {
    const out = new Array<string>(inputs.length);
    let next = 0;
    let done = 0;
    let failed: unknown = null;
    const worker = async () => {
      while (failed === null) {
        signal?.throwIfAborted();
        const i = next++;
        if (i >= inputs.length) return;
        try {
          out[i] = await llm(fill(tpl, inputs[i]!), { signal, stage, depth, index: i });
        } catch (e) {
          failed = new SummarizeError(`${stage === 'map' ? '分割した要約' : 'まとめ'}（段 ${depth}・${i + 1}/${inputs.length} 番目）に失敗しました: ${(e as Error).message}`, { cause: e });
          return;
        }
        onProgress?.({ stage, depth, done: ++done, total: inputs.length });
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, inputs.length)) }, worker));
    if (failed !== null) throw failed;
    signal?.throwIfAborted();
    return out;
  };
  let parts = splitByTokens(text, chunkTokens);
  if (parts.length === 1 && estimateTokens(text) <= chunkTokens) return (await runAll(parts, 'map', 0, mapPrompt))[0]!.trim();
  let summaries = await runAll(parts, 'map', 0, mapPrompt);
  for (let depth = 1; ; depth++) {
    const joined = summaries.map((s) => s.trim()).join('\n\n');
    if (estimateTokens(joined) <= chunkTokens) return (await runAll([joined], 'reduce', depth, reducePrompt))[0]!.trim();
    if (depth > maxDepth) throw new SummarizeError(`要約が ${maxDepth} 段でも収まりませんでした（${estimateTokens(joined)} > ${chunkTokens}）。LLM の出力が元より短くなっていない可能性があります`);
    parts = splitByTokens(joined, chunkTokens);
    if (parts.length >= summaries.length && depth > 1 && estimateTokens(joined) >= estimateTokens(summaries.join('')) * 0.98) throw new SummarizeError('要約を重ねても縮まりません（LLM の出力が短くなっていません）');
    summaries = await runAll(parts, 'reduce', depth, reducePrompt);
  }
};
