import { MockEmbeddingModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { EmbeddingDimensionError, chunkDocument, embedChunks, embedTexts } from './embeddings';

const md = [
  '前書きの段落。',
  '',
  '# 社内手順',
  '',
  '## VPN',
  '',
  'VPN の設定は次のとおり。' + 'あ'.repeat(120) + '。',
  '',
  '```bash',
  '# これは見出しではない',
  'vpn connect',
  '```',
  '',
  '## 経費',
  '',
  '経費は月末までに申請する。',
].join('\n');

/** 値の長さから決まる 3 次元のベクトルを返すモデル。 */
const model = (dims = 3, maxPerCall = 1000) =>
  new MockEmbeddingModelV4({
    maxEmbeddingsPerCall: maxPerCall,
    doEmbed: async ({ values }) => ({ embeddings: values.map((v) => Array.from({ length: dims }, (_, i) => v.length + i)), usage: { tokens: values.length * 2 }, warnings: [] }),
  });

describe('chunkDocument', () => {
  it('見出しの階層を保ち、コードフェンス内の # は見出しにしない', () => {
    const chunks = chunkDocument({ id: 'doc1', text: md });
    expect(chunks.map((c) => c.headings)).toEqual([[], ['社内手順', 'VPN'], ['社内手順', '経費']]);
    expect(chunks[1]!.text).toContain('# これは見出しではない');
    expect(chunks[1]!.embeddingText.startsWith('社内手順 > VPN\n')).toBe(true);
    expect(chunks.map((c) => c.id)).toEqual(['doc1#0', 'doc1#1', 'doc1#2']);
    // start / end は元テキストの該当箇所を指す
    for (const c of chunks) expect(md.slice(c.start, c.end).trim()).toBe(c.text);
  });

  it('maxChars 以内で文末を優先して切り、overlap だけ重ね、短すぎる末尾は前に寄せる', () => {
    const text = Array.from({ length: 30 }, (_, i) => `文${String(i).padStart(2, '0')}の内容です。`).join('');
    const chunks = chunkDocument({ id: 'd', text }, { maxChars: 100, overlap: 20, minChars: 10 });
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks.slice(0, -1)) {
      expect(c.text.length).toBeLessThanOrEqual(100);
      expect(c.text.endsWith('。')).toBe(true);
    }
    expect(text.slice(chunks[1]!.start, chunks[0]!.end).length).toBeGreaterThan(0); // 重なりがある
    const joined = chunkDocument({ id: 'd', text: 'あ'.repeat(95) + '。' + 'い'.repeat(5) }, { maxChars: 96, overlap: 0, minChars: 10 });
    expect(joined).toHaveLength(1);
  });

  it('title を見出しの先頭に足し、不正な設定は拒否する', () => {
    expect(chunkDocument({ id: 'x', text: '本文', title: '就業規則' })[0]!.headings).toEqual(['就業規則']);
    expect(chunkDocument({ id: 'x', text: '  \n\n ' })).toEqual([]);
    expect(() => chunkDocument({ id: 'x', text: 'a' }, { maxChars: 100, overlap: 50 })).toThrow(RangeError);
    expect(() => chunkDocument({ id: '', text: 'a' })).toThrow(RangeError);
  });

  it('サロゲートペア（絵文字）を割らない', () => {
    const text = '😀'.repeat(80);
    for (const c of chunkDocument({ id: 'e', text }, { maxChars: 51, overlap: 0 })) expect(c.text).not.toMatch(/[\ud800-\udbff]$|^[\udc00-\udfff]/);
  });
});

describe('embedTexts / embedChunks', () => {
  it('batchSize ごとに embedMany を呼び、順序を保ち、進捗とトークン数を返す', async () => {
    const m = model();
    const progress: number[] = [];
    const values = Array.from({ length: 7 }, (_, i) => 'x'.repeat(i + 1));
    const r = await embedTexts(m, values, { batchSize: 3, dimensions: 3, onProgress: (d) => progress.push(d) });
    expect(m.doEmbedCalls.map((c) => c.values.length)).toEqual([3, 3, 1]);
    expect(r.embeddings.map((e) => e[0])).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(r.tokens).toBe(14);
    expect(progress).toEqual([3, 6, 7]);
  });

  it('次元数が違えば EmbeddingDimensionError、空文字・長すぎる値は呼ぶ前に拒否する', async () => {
    await expect(embedTexts(model(4), ['a'], { dimensions: 3 })).rejects.toBeInstanceOf(EmbeddingDimensionError);
    const m = model();
    await expect(embedTexts(m, ['a', ' '])).rejects.toThrow('1 件目が空');
    await expect(embedTexts(m, ['a'.repeat(11)], { maxCharsPerValue: 10 })).rejects.toThrow('長すぎます');
    expect(m.doEmbedCalls).toHaveLength(0);
  });

  it('requestDimensions のときだけ dimensions をモデルに渡し、中断されたら次のバッチを呼ばない', async () => {
    const m = model();
    await embedTexts(m, ['a'], { dimensions: 3, requestDimensions: true });
    await embedTexts(m, ['a'], { dimensions: 3 });
    expect(m.doEmbedCalls.map((c) => c.dimensions)).toEqual([3, undefined]);
    const ac = new AbortController();
    const m2 = model();
    const p = embedTexts(m2, ['a', 'b', 'c'], { batchSize: 1, onProgress: (d) => d === 1 && ac.abort(), abortSignal: ac.signal });
    await expect(p).rejects.toThrow();
    expect(m2.doEmbedCalls).toHaveLength(1);
  });

  it('embedChunks は embeddingText（見出し付き）を埋め込む', async () => {
    const m = model();
    const chunks = chunkDocument({ id: 'doc1', text: md });
    const out = await embedChunks(m, chunks, { dimensions: 3 });
    expect(out[1]!.embedding).toHaveLength(3);
    expect(m.doEmbedCalls[0]!.values[1]).toContain('社内手順 > VPN');
  });
});
