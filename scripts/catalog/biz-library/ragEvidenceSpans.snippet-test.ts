import { describe, expect, it } from 'vitest';
import { verifyRagEvidenceSpans } from './ragEvidenceSpans';

const sources = [{ id: 'doc1', version: 'v1', text: '返品は到着から30日以内です。😀送料は当社負担。' }, { id: 'doc1', version: 'v2', text: '別の版' }];
const cite = (over = {}) => ({ id: 'doc1', version: 'v1', start: 0, end: 3, quote: '返品は', ...over });

describe('ragEvidenceSpans', () => {
  it('引用が出典の該当範囲と一致すれば通す', () => {
    expect(verifyRagEvidenceSpans(sources, [cite()])).toEqual([cite()]);
  });
  it('範囲は UTF-16 ではなくコードポイントで数える（絵文字 1 文字 = 1）', () => {
    const text = Array.from(sources[0]!.text);
    const i = text.indexOf('😀');
    expect(verifyRagEvidenceSpans(sources, [cite({ start: i, end: i + 3, quote: '😀送料' })])).toHaveLength(1);
  });
  it('文面が違う・範囲が出典を超える引用は拒否する（でっち上げ引用の検出）', () => {
    expect(() => verifyRagEvidenceSpans(sources, [cite({ quote: '返金は' })])).toThrow('does not match');
    expect(() => verifyRagEvidenceSpans(sources, [cite({ start: 0, end: 999, quote: 'x' })])).toThrow();
  });
  it('版が違えば別の出典として扱う', () => {
    expect(() => verifyRagEvidenceSpans(sources, [cite({ version: 'v2' })])).toThrow('does not match');
    expect(() => verifyRagEvidenceSpans(sources, [cite({ version: 'v9' })])).toThrow('Invalid RAG citation span');
  });
  it('不正な範囲・引用の個数超過・出典の重複は拒否する', () => {
    expect(() => verifyRagEvidenceSpans(sources, [cite({ start: 3, end: 3 })])).toThrow(TypeError);
    expect(() => verifyRagEvidenceSpans(sources, [cite({ start: -1 })])).toThrow(TypeError);
    expect(() => verifyRagEvidenceSpans(sources, [cite({ start: 0, end: 501 })])).toThrow(TypeError);
    expect(() => verifyRagEvidenceSpans(sources, Array(21).fill(cite()))).toThrow(RangeError);
    expect(() => verifyRagEvidenceSpans([sources[0]!, sources[0]!], [])).toThrow('Duplicate');
  });
});
