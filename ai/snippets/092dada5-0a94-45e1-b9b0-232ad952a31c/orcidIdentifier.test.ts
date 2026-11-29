import { describe, expect, it } from 'vitest';
import { normalizeOrcid } from './orcidIdentifier';

describe('orcidIdentifier', () => {
  it('ハイフンあり・なし・URL 形式を同じ ID に正規化する', () => {
    const want = { id: '0000-0002-1825-0097', uri: 'https://orcid.org/0000-0002-1825-0097' };
    expect(normalizeOrcid('0000-0002-1825-0097')).toEqual(want);
    expect(normalizeOrcid('0000000218250097')).toEqual(want);
    expect(normalizeOrcid(' https://orcid.org/0000-0002-1825-0097 ')).toEqual(want);
  });
  it('チェックディジット X（10）を受け付け、小文字 x も正規化する', () => {
    expect(normalizeOrcid('0000-0002-9079-593X').id).toBe('0000-0002-9079-593X');
    expect(normalizeOrcid('0000-0002-9079-593x').id).toBe('0000-0002-9079-593X');
  });
  it('チェックディジットの違い・形式の誤りは拒否する', () => {
    expect(() => normalizeOrcid('0000-0002-1825-0098')).toThrow('checksum');
    expect(() => normalizeOrcid('0000-0002-1825')).toThrow('format');
    expect(() => normalizeOrcid('http://orcid.org/0000-0002-1825-0097')).toThrow('format');
    expect(() => normalizeOrcid('')).toThrow('format');
  });
});
