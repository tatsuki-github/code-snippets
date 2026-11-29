import { describe, expect, it } from 'vitest';
import { GlossaryError, checkGlossary, protectTerms, type GlossaryTerm } from './glossaryTranslation';

const glossary: GlossaryTerm[] = [{ source: '見積書', target: 'quotation', forbidden: ['estimate', 'quote'] }, { source: '請求書', target: 'invoice' }, { source: '請求書番号', target: 'invoice number' }];

describe('glossaryTranslation', () => {
  it('翻訳前に用語を目印に置き換え、翻訳後に決まった訳語へ戻す', () => {
    const p = protectTerms('見積書を確認して、請求書を送ります。', glossary);
    expect(p.text).toBe('⟦0⟧を確認して、⟦1⟧を送ります。');
    expect(p.restore('I will send ⟦1⟧ after checking ⟦0⟧.')).toEqual({ text: 'I will send invoice after checking quotation.', missing: [] });
  });
  it('長い用語を優先して置き換える（「請求書番号」を「請求書」+「番号」に分けない）', () => {
    const p = protectTerms('請求書番号と請求書', glossary);
    expect(p.text).toBe('⟦2⟧と⟦1⟧');
    expect(p.restore('⟦2⟧ and ⟦1⟧').text).toBe('invoice number and invoice');
  });
  it('同じ用語が何回出ても、すべて置き換えて戻す', () => {
    const p = protectTerms('見積書と見積書', glossary);
    expect(p.restore('⟦0⟧ and ⟦0⟧').text).toBe('quotation and quotation');
  });
  it('翻訳で目印が消えた用語は missing に返す（訳語を黙って落とさない）', () => {
    const p = protectTerms('見積書と請求書', glossary);
    expect(p.restore('and ⟦1⟧ only')).toEqual({ text: 'and invoice only', missing: ['見積書'] });
  });
  it('英字の原語は大文字小文字を区別しない（既定）。区別する指定もできる', () => {
    const g: GlossaryTerm[] = [{ source: 'Order', target: '注文' }];
    expect(protectTerms('order and ORDER', g).text).toBe('⟦0⟧ and ⟦0⟧');
    expect(protectTerms('order and Order', [{ ...g[0]!, caseSensitive: true }]).text).toBe('order and ⟦0⟧');
  });
  it('正規表現の記号を含む用語も、そのままの文字列として扱う', () => {
    const g: GlossaryTerm[] = [{ source: 'C++ (言語)', target: 'C++' }];
    expect(protectTerms('C++ (言語) を使う', g).text).toBe('⟦0⟧ を使う');
  });
  it('検査: 原文にある用語の訳語が訳文に無ければ missing-target、禁止訳が混じれば forbidden', () => {
    expect(checkGlossary('見積書を送ります', 'I will send the estimate.', glossary)).toEqual([
      { source: '見積書', kind: 'missing-target', detail: 'quotation' }, { source: '見積書', kind: 'forbidden', detail: 'estimate' },
    ]);
    expect(checkGlossary('見積書を送ります', 'I will send the quotation.', glossary)).toEqual([]);
  });
  it('検査: 原文にない用語は、訳語が無くてもよい（禁止訳が混じっていれば指摘する）', () => {
    expect(checkGlossary('こんにちは', 'Hello', glossary)).toEqual([]);
    expect(checkGlossary('こんにちは', 'Hello, a quote', glossary)).toEqual([{ source: '見積書', kind: 'forbidden', detail: 'quote' }]);
  });
  it('用語集の不備（空の語・原語の重複）や、原文に目印の文字がある場合は拒否する', () => {
    expect(() => protectTerms('x', [{ source: '', target: 'a' }])).toThrow(GlossaryError);
    expect(() => protectTerms('x', [{ source: 'A', target: 'a' }, { source: 'a', target: 'b' }])).toThrow('重複');
    expect(() => protectTerms('危険 ⟦0⟧ 文字', glossary)).toThrow('目印');
    expect(() => checkGlossary('x', 'y', [{ source: 'a', target: '' }])).toThrow(GlossaryError);
  });
});
