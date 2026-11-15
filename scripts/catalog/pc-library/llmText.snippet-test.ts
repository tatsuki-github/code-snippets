import { describe, expect, it } from 'vitest';
import { SummarizeError, estimateTokens, splitByTokens, summarizeLong, truncateToTokens, type LlmFn } from './llmText';

describe('estimateTokens（概算の性質）', () => {
  it('空は 0。英単語は約 4 文字で 1 トークン。日本語は 1 文字 1 トークン強。空白は軽い。長くなれば単調に増える', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('hello world')).toBeGreaterThanOrEqual(3);
    expect(estimateTokens('hello world')).toBeLessThanOrEqual(5);
    expect(estimateTokens('あいうえお')).toBe(6);
    expect(estimateTokens('日本語のテキスト'.repeat(100))).toBeGreaterThan(estimateTokens('English text'.repeat(100)) / 2);
    expect(estimateTokens('a b'.repeat(1000))).toBeGreaterThan(estimateTokens('a b'.repeat(100)));
    let prev = 0;
    for (let n = 1; n <= 200; n += 7) { const t = estimateTokens('日本語 mixed text 😀 ' .repeat(n)); expect(t).toBeGreaterThanOrEqual(prev); prev = t; }
  });
  it('2 つのテキストをつなげた概算は、それぞれの合計から大きくずれない（加法性）。サロゲートペア・制御文字・巨大な入力でも例外にならない', () => {
    const a = '今日は晴れです。Hello, world! ';
    const b = 'The quick brown fox jumps over the lazy dog. 吾輩は猫である。';
    expect(Math.abs(estimateTokens(a + b) - (estimateTokens(a) + estimateTokens(b)))).toBeLessThanOrEqual(2);
    expect(estimateTokens('😀𠮷\u0000​\uFEFF')).toBeGreaterThan(0);
    const t = Date.now();
    expect(estimateTokens('x'.repeat(5_000_000))).toBeGreaterThan(1_000_000);
    expect(Date.now() - t).toBeLessThan(3000);
  });
});

describe('truncateToTokens', () => {
  it('収まるならそのまま。収まらなければ予算以下になり、目印が付く。行・文の区切りを優先する。開始側から残すこともできる', () => {
    expect(truncateToTokens('short', 100)).toBe('short');
    const text = Array.from({ length: 200 }, (_, i) => `これは ${i} 行目の文章です。`).join('\n');
    for (const budget of [10, 50, 300]) {
      const out = truncateToTokens(text, budget);
      expect(estimateTokens(out), `budget ${budget}`).toBeLessThanOrEqual(budget);
      expect(out.endsWith('…（以下省略）')).toBe(true);
    }
    const out = truncateToTokens(text, 300);
    expect(out.slice(0, -'…（以下省略）'.length).endsWith('\n')).toBe(true); // 行の途中で切らない
    const tail = truncateToTokens(text, 100, { from: 'start', marker: '（前略）' });
    expect(tail.startsWith('（前略）')).toBe(true);
    expect(text.endsWith(tail.slice('（前略）'.length))).toBe(true);
    expect(estimateTokens(tail)).toBeLessThanOrEqual(100);
    expect(truncateToTokens('abc', 0)).toBe('');
    expect(truncateToTokens('𠮷'.repeat(100), 20)).not.toContain('\uFFFD'); // サロゲートペアを壊さない
  });
});

describe('splitByTokens', () => {
  const doc = Array.from({ length: 60 }, (_, p) => Array.from({ length: 5 }, (_, s) => `段落${p}の第${s}文です。`).join('') ).join('\n\n');
  it('すべてのブロックが上限以下で、つなげると元に戻る（重ならない設定）。段落の区切りを優先する', () => {
    for (const max of [30, 100, 400]) {
      const blocks = splitByTokens(doc, max);
      expect(blocks.join(''), `max ${max}`).toBe(doc);
      for (const b of blocks) expect(estimateTokens(b), `max ${max}`).toBeLessThanOrEqual(max);
    }
    const blocks = splitByTokens(doc, 400);
    expect(blocks.slice(0, -1).every((b) => b.endsWith('\n\n') || b.endsWith('。'))).toBe(true);
    expect(blocks.filter((b) => !b.endsWith('\n\n')).length).toBeLessThan(blocks.length); // 多くは段落の終わりで切れる
  });
  it('区切りがない巨大な 1 行・日本語・絵文字でも分けられる。overlap は前のブロックの末尾を重ねる。引数の検証', () => {
    const line = 'あ'.repeat(5000);
    const bs = splitByTokens(line, 100);
    expect(bs.join('')).toBe(line);
    expect(bs.every((b) => estimateTokens(b) <= 100)).toBe(true);
    const emoji = '😀'.repeat(300);
    expect(splitByTokens(emoji, 50).join('')).toBe(emoji);
    const ov = splitByTokens(doc, 200, { overlapTokens: 30 });
    expect(ov.length).toBeGreaterThan(splitByTokens(doc, 200).length - 1);
    for (let i = 1; i < ov.length; i++) {
      // 前のブロックの末尾が、次のブロックの先頭に重なっている（最長の重なりが 1 文字以上）
      let overlap = 0;
      for (let len = Math.min(ov[i - 1]!.length, ov[i]!.length); len > 0; len--) if (ov[i - 1]!.endsWith(ov[i]!.slice(0, len))) { overlap = len; break; }
      expect(overlap, `ブロック ${i}`).toBeGreaterThan(0);
      expect(estimateTokens(ov[i]!)).toBeLessThanOrEqual(200);
    }
    expect(splitByTokens(doc, 200, { overlapTokens: 30 }).join('').length).toBeGreaterThan(doc.length); // 重ねたぶん長い
    expect(splitByTokens('', 10)).toEqual(['']);
    expect(() => splitByTokens('x', 0)).toThrow(RangeError);
    expect(() => splitByTokens('x', 10, { overlapTokens: 10 })).toThrow(RangeError);
  });
});

/** 決まった動作の偽の LLM: 入力の本文を 1/4 に縮めて返す（先頭の行 + 先頭付近）。呼び出しを記録する。 */
const fakeLlm = (log: { prompt: string; stage: string; depth: number; index: number }[] = [], opts: { delay?: number; failAt?: (c: number) => boolean; shrink?: number } = {}): LlmFn => {
  let calls = 0;
  let active = 0;
  return async (prompt, o) => {
    const c = calls++;
    log.push({ prompt, stage: o.stage, depth: o.depth, index: o.index });
    active++;
    (fakeLlm as unknown as { maxActive: number }).maxActive = Math.max((fakeLlm as unknown as { maxActive?: number }).maxActive ?? 0, active);
    try {
      if (opts.delay) await new Promise((r) => setTimeout(r, opts.delay));
      if (opts.failAt?.(c)) throw new Error(`llm failed #${c}`);
      const body = prompt.split('\n\n').slice(1).join('\n\n');
      return body.slice(0, Math.max(5, Math.floor(body.length * (opts.shrink ?? 0.25))));
    } finally { active--; }
  };
};

describe('summarizeLong（偽の LLM で）', () => {
  const doc = Array.from({ length: 300 }, (_, i) => `第${i}節: これは長い文書の一部です。` + '内容'.repeat(20)).join('\n');
  it('短い文書は 1 回だけ呼ぶ。空文書は呼ばない', async () => {
    const log: { prompt: string }[] = [];
    const out = await summarizeLong('短い文章です。', fakeLlm(log as never), { chunkTokens: 1000 });
    expect(log).toHaveLength(1);
    expect(out.length).toBeGreaterThan(0);
    expect(log[0]!.prompt).toContain('短い文章です。');
    const log2: unknown[] = [];
    expect(await summarizeLong('  \n ', fakeLlm(log2 as never))).toBe('');
    expect(log2).toHaveLength(0);
  });
  it('長い文書: 分割して要約し（map）、まとめを繰り返し（reduce）、最後の 1 回で収まる。どの呼び出しも本文は予算以下。段が進むたびに縮む', async () => {
    const log: { prompt: string; stage: string; depth: number; index: number }[] = [];
    const chunk = 400;
    const out = await summarizeLong(doc, fakeLlm(log), { chunkTokens: chunk });
    const maps = log.filter((l) => l.stage === 'map');
    expect(maps.length).toBeGreaterThan(3);
    expect(log.at(-1)).toMatchObject({ stage: 'reduce', index: 0 });
    for (const l of log) expect(estimateTokens(l.prompt.split('\n\n').slice(1).join('\n\n')), `${l.stage}/${l.depth}`).toBeLessThanOrEqual(chunk + 5);
    const depths = [...new Set(log.map((l) => l.depth))];
    expect(depths).toEqual(depths.slice().sort((a, b) => a - b));
    expect(out.length).toBeLessThan(doc.length / 4);
    // 元の文書のすべての部分が map に渡っている（取りこぼしがない）
    const covered = maps.map((m) => m.prompt.split('\n\n').slice(1).join('\n\n')).join('');
    expect(covered.replace(/\s/g, '')).toBe(doc.replace(/\s/g, ''));
  });
  it('順序が保たれる（map の出力が元の順に並んで次の段へ渡る）', async () => {
    const llm: LlmFn = async (prompt, o) => (o.stage === 'map' ? `[${o.index}]` : `R:${prompt.split('\n\n').slice(1).join('|')}`);
    const out = await summarizeLong(doc, llm, { chunkTokens: 600 });
    const idx = [...out.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
    expect(idx.length).toBeGreaterThan(2);
    expect(idx).toEqual(idx.slice().sort((a, b) => a - b));
  });
  it('同時に呼ぶ数は concurrency 以下で、実際に並列になる', async () => {
    (fakeLlm as unknown as { maxActive: number }).maxActive = 0;
    await summarizeLong(doc, fakeLlm([], { delay: 20 }), { chunkTokens: 500, concurrency: 3 });
    expect((fakeLlm as unknown as { maxActive: number }).maxActive).toBe(3);
    (fakeLlm as unknown as { maxActive: number }).maxActive = 0;
    await summarizeLong(doc, fakeLlm([], { delay: 5 }), { chunkTokens: 500, concurrency: 1 });
    expect((fakeLlm as unknown as { maxActive: number }).maxActive).toBe(1);
  });
  it('LLM の失敗は、段階と位置を含む SummarizeError（原因つき）。失敗したら、残りの呼び出しを始めない。進み具合の通知', async () => {
    const log: unknown[] = [];
    const err = await summarizeLong(doc, fakeLlm(log as never, { failAt: (c) => c === 2 }), { chunkTokens: 500, concurrency: 1 }).catch((e) => e);
    expect(err).toBeInstanceOf(SummarizeError);
    expect(err.message).toMatch(/分割した要約.*3\/\d+/);
    expect((err.cause as Error).message).toBe('llm failed #2');
    expect(log).toHaveLength(3);
    const progress: string[] = [];
    await summarizeLong(doc, fakeLlm(), { chunkTokens: 500, onProgress: (p) => progress.push(`${p.stage}${p.depth}:${p.done}/${p.total}`) });
    expect(progress[0]).toMatch(/^map0:1\//);
    expect(progress.at(-1)).toMatch(/^reduce\d+:1\/1$/);
  });
  it('中断（AbortSignal）。要約が縮まない LLM（元と同じ長さを返す）は、無限に繰り返さず SummarizeError', async () => {
    const ctl = new AbortController();
    const p = summarizeLong(doc, fakeLlm([], { delay: 30 }), { chunkTokens: 400, signal: ctl.signal, concurrency: 1 });
    setTimeout(() => ctl.abort(new Error('stop')), 50);
    await expect(p).rejects.toThrow('stop');
    const echo: LlmFn = async (prompt) => prompt.split('\n\n').slice(1).join('\n\n'); // 縮めない
    await expect(summarizeLong(doc, echo, { chunkTokens: 400 })).rejects.toBeInstanceOf(SummarizeError);
  });
  it('プロンプトの {text} への埋め込み: $& や $1 を含む本文もそのまま入る。{text} がないテンプレートは末尾に付ける', async () => {
    const seen: string[] = [];
    const llm: LlmFn = async (prompt) => { seen.push(prompt); return 'ok'; };
    await summarizeLong("price: $& and $1 and $'", llm, { mapPrompt: '要約: {text} 以上' });
    expect(seen[0]).toBe("要約: price: $& and $1 and $' 以上");
    await summarizeLong('本文', llm, { mapPrompt: '要約して' });
    expect(seen[1]).toBe('要約して\n\n本文');
  });
});
