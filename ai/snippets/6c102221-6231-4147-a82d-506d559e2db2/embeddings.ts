/**
 * RAG の取り込み: 文書を見出し付きのチャンクに分け、Vercel AI SDK 7 の embedMany でまとめて埋め込む。
 * - chunkDocument: Markdown の見出し（#〜######、コードフェンス内は除く）ごとに区切り、段落 → 文末 → 空白の順に切れ目を探して
 *   maxChars 以内・overlap 文字の重なりで分ける。各チャンクに見出しの階層（headings）と元テキスト上の位置（start / end）を持たせ、
 *   埋め込み用の文（embeddingText）には見出しを前置きする（「手順 > VPN」のような文脈が検索に効く）。
 * - embedTexts / embedChunks: batchSize 件ずつ embedMany を呼び（進捗・中断・並列数を制御）、次元数・数値の妥当性を確かめる。
 *   embedMany 自体もモデルの上限（maxEmbeddingsPerCall）で分割するが、ここでは 1 回の要求量と失敗時のやり直し単位を自分で決める。
 * 文字数基準（トークン数ではない）。日本語は 1 文字 ≒ 1〜2 トークンなので、埋め込みモデルの入力上限（例: 8,191 トークン）に余裕を持たせる。
 * ※ 見出しを扱わない単純な分割は既存の chunkText（biz-library）。こちらは見出しの保持と埋め込みまでを一続きで行う。
 */
import { embedMany, type EmbeddingModel } from 'ai';

export interface ChunkOptions {
  /** 1 チャンクの最大文字数（見出しの前置きは含まない、既定 1,000）。 */
  maxChars?: number;
  /** 前のチャンクと重ねる文字数（既定 150。maxChars の半分未満）。 */
  overlap?: number;
  /** これより短い末尾の断片は直前のチャンクに足す（既定 50）。 */
  minChars?: number;
}

export interface DocumentChunk {
  /** `${docId}#${index}`（ストアのキーにするときは各ストアの規則に合わせて変換する）。 */
  id: string;
  docId: string;
  index: number;
  /** 本文（見出し行を除く）。 */
  text: string;
  /** 見出しの階層（上位から）。 */
  headings: string[];
  /** 埋め込みに使う文（見出しを前置き）。 */
  embeddingText: string;
  /** 元テキスト上の位置（UTF-16）。出典の該当箇所の強調に使う。 */
  start: number;
  end: number;
}

interface Section { headings: string[]; start: number; end: number }

/** Markdown を見出しで区切る（コードフェンス内の # は見出しとみなさない）。 */
function splitSections(text: string): Section[] {
  const sections: Section[] = [];
  const stack: { level: number; title: string }[] = [];
  let cur: Section = { headings: [], start: 0, end: text.length };
  let fence: string | null = null;
  let pos = 0;
  for (const line of text.split('\n')) {
    const lineStart = pos;
    pos += line.length + 1;
    const f = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (f) {
      if (!fence) fence = f[1]![0]!.repeat(f[1]!.length);
      else if (line.trim().startsWith(fence)) fence = null;
      continue;
    }
    if (fence) continue;
    const h = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!h) continue;
    cur.end = lineStart;
    sections.push(cur);
    const level = h[1]!.length;
    while (stack.length && stack.at(-1)!.level >= level) stack.pop();
    stack.push({ level, title: h[2]! });
    cur = { headings: stack.map((s) => s.title), start: Math.min(pos, text.length), end: text.length };
  }
  sections.push(cur);
  return sections.filter((s) => text.slice(s.start, s.end).trim().length > 0);
}

/** [start, hardEnd] の後半で最も後ろの良い切れ目（段落 > 文末 > 空白）。なければ hardEnd。 */
function boundary(text: string, start: number, hardEnd: number): number {
  const min = start + Math.floor((hardEnd - start) / 2);
  const w = text.slice(min, hardEnd);
  const para = w.lastIndexOf('\n\n');
  if (para >= 0) return min + para + 2;
  let sentence = -1;
  for (const m of w.matchAll(/[。！？!?]+[」』）)]?|\.\s|\n/g)) sentence = m.index! + m[0].length;
  if (sentence > 0) return min + sentence;
  const space = w.lastIndexOf(' ');
  return space >= 0 ? min + space + 1 : hardEnd;
}

/** 文書をチャンクに分ける。 */
export function chunkDocument(doc: { id: string; text: string; title?: string }, o: ChunkOptions = {}): DocumentChunk[] {
  const max = o.maxChars ?? 1_000;
  const overlap = o.overlap ?? 150;
  const minChars = o.minChars ?? 50;
  if (!Number.isInteger(max) || max < 50) throw new RangeError('maxChars は 50 以上の整数');
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= max / 2) throw new RangeError('overlap は 0 以上 maxChars/2 未満の整数');
  if (!doc.id) throw new RangeError('doc.id が空です');
  const text = doc.text.replace(/\r\n?/g, '\n');
  const out: DocumentChunk[] = [];
  for (const sec of splitSections(text)) {
    const pieces: { start: number; end: number }[] = [];
    let s = sec.start;
    while (s < sec.end) {
      while (s < sec.end && /\s/.test(text[s]!)) s++;
      if (s >= sec.end) break;
      let e = Math.min(sec.end, s + max);
      if (e < sec.end) e = boundary(text, s, e);
      if (e < sec.end && /[\ud800-\udbff]/.test(text[e - 1]!)) e--; // サロゲートペアを割らない
      pieces.push({ start: s, end: e });
      if (e >= sec.end) break;
      let next = e - overlap;
      if (next <= s) next = e;
      if (/[\udc00-\udfff]/.test(text[next] ?? '')) next++;
      s = next;
    }
    // 短すぎる末尾は前に寄せる（最大長を少し超えてもよい）
    if (pieces.length >= 2 && text.slice(pieces.at(-1)!.start, pieces.at(-1)!.end).trim().length < minChars) {
      const last = pieces.pop()!;
      pieces.at(-1)!.end = last.end;
    }
    const headings = doc.title && sec.headings[0] !== doc.title ? [doc.title, ...sec.headings] : sec.headings;
    for (const p of pieces) {
      const body = text.slice(p.start, p.end).trim();
      if (!body) continue;
      const index = out.length;
      out.push({
        id: `${doc.id}#${index}`, docId: doc.id, index, text: body, headings,
        embeddingText: headings.length ? `${headings.join(' > ')}\n${body}` : body,
        start: p.start, end: p.start + text.slice(p.start, p.end).trimEnd().length,
      });
    }
  }
  return out;
}

export class EmbeddingDimensionError extends Error {
  constructor(readonly index: number, readonly expected: number, readonly actual: number) {
    super(`埋め込みの次元数が想定と違います（${index} 件目: 期待 ${expected}・実際 ${actual}）。モデルとインデックスの次元をそろえてください`);
    this.name = 'EmbeddingDimensionError';
  }
}

export interface EmbedOptions {
  /** 期待する次元数（インデックスの列と同じ値）。省略時は最初の結果にそろっているかだけを確かめる。 */
  dimensions?: number;
  /** true なら dimensions をモデルに要求する（text-embedding-3 系など、次元を縮められるモデルだけ）。 */
  requestDimensions?: boolean;
  /** 1 回の embedMany に渡す件数（既定 96）。 */
  batchSize?: number;
  /** embedMany 内の並列数（既定 2。429 を避けたいなら 1）。 */
  maxParallelCalls?: number;
  /** 1 件の最大文字数（既定 8,000。超えたらエラー。分割の設定を見直す）。 */
  maxCharsPerValue?: number;
  maxRetries?: number;
  abortSignal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

/** 文字列の配列をバッチで埋め込む。順序は入力と同じ。 */
export async function embedTexts(model: EmbeddingModel, values: string[], o: EmbedOptions = {}): Promise<{ embeddings: number[][]; tokens: number }> {
  const batchSize = o.batchSize ?? 96;
  const maxChars = o.maxCharsPerValue ?? 8_000;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 2048) throw new RangeError('batchSize は 1〜2048 の整数');
  values.forEach((v, i) => {
    if (!v.trim()) throw new RangeError(`${i} 件目が空です（空文字はモデルが拒否する）`);
    if (v.length > maxChars) throw new RangeError(`${i} 件目が長すぎます（${v.length} 文字 > ${maxChars}）`);
  });
  const embeddings: number[][] = [];
  let tokens = 0;
  let expected = o.dimensions;
  for (let i = 0; i < values.length; i += batchSize) {
    o.abortSignal?.throwIfAborted();
    const batch = values.slice(i, i + batchSize);
    const r = await embedMany({
      model,
      values: batch,
      maxParallelCalls: o.maxParallelCalls ?? 2,
      maxRetries: o.maxRetries,
      abortSignal: o.abortSignal,
      ...(o.requestDimensions && o.dimensions ? { dimensions: o.dimensions } : {}),
    });
    if (r.embeddings.length !== batch.length) throw new Error(`埋め込みの件数が合いません（${batch.length} 件中 ${r.embeddings.length} 件）`);
    r.embeddings.forEach((e, j) => {
      expected ??= e.length;
      if (e.length !== expected) throw new EmbeddingDimensionError(i + j, expected, e.length);
      if (!e.every(Number.isFinite)) throw new Error(`${i + j} 件目の埋め込みに数値でない値があります`);
    });
    embeddings.push(...r.embeddings);
    tokens += r.usage?.tokens ?? 0;
    o.onProgress?.(embeddings.length, values.length);
  }
  return { embeddings, tokens };
}

/** チャンクに埋め込みを付ける（embeddingText を使う）。 */
export async function embedChunks<C extends Pick<DocumentChunk, 'embeddingText'>>(model: EmbeddingModel, chunks: C[], o: EmbedOptions = {}): Promise<(C & { embedding: number[] })[]> {
  const { embeddings } = await embedTexts(model, chunks.map((c) => c.embeddingText), o);
  return chunks.map((c, i) => ({ ...c, embedding: embeddings[i]! }));
}
