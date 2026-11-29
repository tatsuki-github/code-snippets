import { describe, expect, it } from 'vitest';
import { Categorizer, normalizeDescription, summarize } from './categorizeTransactions';

const rules = [
  { category: '食費', keywords: ['セブンイレブン', 'マクドナルド'] },
  { category: '交通費', keywords: ['JR東日本', 'モバイルSuica'] },
  { category: '交際費', keywords: ['居酒屋'], priority: 1 },
  { category: '外食', keywords: ['居酒屋マクドナルド風'] },
];
const tx = (description: string, amount = -100, id = description) => ({ id, description, amount });

describe('categorizeTransactions', () => {
  it('正規化: 全角半角・カナ・記号・数字の並び・株式会社を吸収', () => {
    expect(normalizeDescription('ｾﾌﾞﾝ-ｲﾚﾌﾞﾝ 新宿店 1234')).toBe(normalizeDescription('セブンイレブン新宿店'));
    expect(normalizeDescription('ＪＲ東日本')).toBe('jr東日本');
    expect(normalizeDescription('株式会社テスト')).toBe('てすと');
  });
  it('キーワードで分類。揺れた表記でも当たる。一致しなければ未分類', () => {
    const c = new Categorizer(rules);
    expect(c.classify(tx('ｾﾌﾞﾝｲﾚﾌﾞﾝ ｼﾝｼﾞｭｸ 1234')).category).toBe('食費');
    expect(c.classify(tx('JR東日本 モバイルSUICA')).category).toBe('交通費');
    expect(c.classify(tx('謎の店 4567'))).toMatchObject({ category: '未分類', source: 'none' });
  });
  it('複数の規則に当たったら、優先度 → より長い（具体的な）キーワードを採る', () => {
    const c = new Categorizer(rules);
    expect(c.classify(tx('居酒屋 さくら')).category).toBe('交際費'); // 優先度 1
    expect(c.classify(tx('居酒屋マクドナルド風')).category).toBe('交際費'); // 優先度が高い方が勝つ
    const c2 = new Categorizer([{ category: 'A', keywords: ['abc'] }, { category: 'B', keywords: ['abcdef'] }]);
    expect(c2.classify(tx('abcdef shop')).category).toBe('B'); // 同じ優先度なら長い方
  });
  it('利用者の訂正を覚える。同じ店名（番号違い）に効き、規則より優先', () => {
    const c = new Categorizer(rules);
    expect(c.classify(tx('セブンイレブン 渋谷')).category).toBe('食費');
    c.learn('セブンイレブン 渋谷 100', '事業の消耗品');
    const r = c.classify(tx('ｾﾌﾞﾝｲﾚﾌﾞﾝ 渋谷 200'));
    expect(r).toMatchObject({ category: '事業の消耗品', source: 'learned' });
    expect(c.classify(tx('セブンイレブン 新宿')).category).toBe('食費');
  });
  it('集計: 費目ごとの合計と件数。支出の大きい順', () => {
    const c = new Categorizer(rules);
    const s = summarize(c.classifyAll([tx('ｾﾌﾞﾝｲﾚﾌﾞﾝ', -500, '1'), tx('マクドナルド', -700, '2'), tx('JR東日本', -3000, '3'), tx('給与', 300000, '4')]));
    expect(s).toEqual([
      { category: '交通費', total: -3000, count: 1 }, { category: '食費', total: -1200, count: 2 }, { category: '未分類', total: 300000, count: 1 },
    ]);
  });
  it('空になるキーワードの規則は拒否。空の摘要は未分類', () => {
    expect(() => new Categorizer([{ category: 'x', keywords: ['123'] }])).toThrow();
    expect(new Categorizer(rules).classify(tx('')).category).toBe('未分類');
  });
});
