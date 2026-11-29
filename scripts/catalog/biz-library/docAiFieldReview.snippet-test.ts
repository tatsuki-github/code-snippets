import { describe, expect, it } from 'vitest';
import { triageAiDocumentFields } from './docAiFieldReview';

const rules = [{ field: 'total', required: true, minimum: 0.8 }, { field: 'memo', required: false, minimum: 0.5 }];
const c = (value: string, confidence: number) => ({ value, confidence });

describe('docAiFieldReview', () => {
  it('OCR と本文抽出の 2 つが一致し、どちらも確信度が基準以上なら自動で受理する（前後の空白は無視）', () => {
    expect(triageAiDocumentFields(rules, { total: c(' 1,200 ', 0.9) }, { total: c('1,200', 0.85) })[0]).toEqual({ field: 'total', decision: 'accept', value: '1,200' });
  });
  it('2 つが食い違えば disagreement（確信度が高くても自動採用しない）', () => {
    expect(triageAiDocumentFields(rules, { total: c('1,200', 0.99) }, { total: c('1,300', 0.99) })[0]).toEqual({ field: 'total', decision: 'disagreement' });
  });
  it('確認が必要: 片方しか読めていない・確信度が基準未満', () => {
    expect(triageAiDocumentFields(rules, { total: c('1,200', 0.99) }, {})[0]).toEqual({ field: 'total', decision: 'review' });
    expect(triageAiDocumentFields(rules, { total: c('1,200', 0.9) }, { total: c('1,200', 0.79) })[0]).toEqual({ field: 'total', decision: 'review' });
  });
  it('どちらも読めなかった項目は、必須なら missing、任意なら omit。空白だけの値は読めなかったものとして扱う', () => {
    const r = triageAiDocumentFields(rules, { memo: c('  ', 0.9) }, {});
    expect(r).toEqual([{ field: 'total', decision: 'missing' }, { field: 'memo', decision: 'omit' }]);
  });
  it('項目の順に結果を返す。継承されたプロパティ名の項目を誤って拾わない', () => {
    const r = triageAiDocumentFields([{ field: 'constructor', required: true, minimum: 0.5 }], {}, {});
    expect(r).toEqual([{ field: 'constructor', decision: 'missing' }]);
  });
  it('不正な方針・候補（確信度が 0〜1 の外、値が文字列でない、項目の重複）は拒否する', () => {
    expect(() => triageAiDocumentFields([rules[0]!, rules[0]!], {}, {})).toThrow('Invalid extraction review policy');
    expect(() => triageAiDocumentFields([{ field: 'x', required: true, minimum: 1.5 }], {}, {})).toThrow(TypeError);
    expect(() => triageAiDocumentFields(rules, { total: c('1', 1.2) }, {})).toThrow('Invalid extraction candidate');
    expect(() => triageAiDocumentFields(rules, { total: { value: 5 as never, confidence: 0.9 } }, {})).toThrow(TypeError);
  });
});
