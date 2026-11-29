import { describe, expect, it } from 'vitest';
import { checkIndependentReports } from './assistantSourceIndependence';

const pubs = [{ origin: 'https://a.example.com', group: 'g1' }, { origin: 'https://b.example.com', group: 'g1' }, { origin: 'https://c.example.com', group: 'g2' }];
const rep = (url: string, claim = 'X') => ({ url, claim });

describe('assistantSourceIndependence', () => {
  it('同じ系列（group）の複数の報道は 1 つの情報源として数える', () => {
    const r = checkIndependentReports([rep('https://a.example.com/1'), rep('https://b.example.com/2')], pubs, 2);
    expect(r).toEqual([{ claim: 'X', confirmed: false, sources: ['https://a.example.com/1'] }]);
  });
  it('独立した系列が定数（quorum）に達したら確認済み。各系列の最初の URL を示す', () => {
    const r = checkIndependentReports([rep('https://a.example.com/1'), rep('https://b.example.com/2'), rep('https://c.example.com/3')], pubs, 2);
    expect(r).toEqual([{ claim: 'X', confirmed: true, sources: ['https://a.example.com/1', 'https://c.example.com/3'] }]);
  });
  it('登録のない発信元・http・資格情報つきの URL は数えない（主張は一覧に残る）', () => {
    const r = checkIndependentReports([rep('https://unknown.example.net/1'), rep('http://c.example.com/1'), rep('https://u:p@c.example.com/1')], pubs, 1);
    expect(r).toEqual([{ claim: 'X', confirmed: false, sources: [] }]);
  });
  it('主張ごとに集計し、URL のフラグメントは除く', () => {
    const r = checkIndependentReports([rep('https://a.example.com/1#top', 'X'), rep('https://c.example.com/9', 'Y')], pubs, 1);
    expect(r).toEqual([{ claim: 'X', confirmed: true, sources: ['https://a.example.com/1'] }, { claim: 'Y', confirmed: true, sources: ['https://c.example.com/9'] }]);
  });
  it('発信元の登録の誤り（パス付き・http・重複・系列なし）と不正な定数は拒否する', () => {
    expect(() => checkIndependentReports([], [{ origin: 'https://a.example.com/', group: 'g' }], 1)).toThrow('Invalid publisher origin');
    expect(() => checkIndependentReports([], [{ origin: 'http://a.example.com', group: 'g' }], 1)).toThrow('Invalid publisher origin');
    expect(() => checkIndependentReports([], [pubs[0]!, pubs[0]!], 1)).toThrow('Invalid publisher origin');
    expect(() => checkIndependentReports([], [{ origin: 'https://a.example.com', group: '' }], 1)).toThrow();
    expect(() => checkIndependentReports([], pubs, 0)).toThrow(RangeError);
    expect(() => checkIndependentReports([{ url: 'https://a.example.com/', claim: '' }], pubs, 1)).toThrow('Missing report claim');
  });
});
