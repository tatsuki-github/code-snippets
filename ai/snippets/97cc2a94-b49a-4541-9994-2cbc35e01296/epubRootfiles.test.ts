import { describe, expect, it } from 'vitest';
import { locateEpubRootfiles } from './epubRootfiles';

const NS = 'urn:oasis:names:tc:opendocument:xmlns:container';
const container = (...rootfiles: string[]) => `<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="${NS}"><rootfiles>${rootfiles.join('')}</rootfiles></container>`;
const rf = (path: string, type = 'application/oebps-package+xml') => `<rootfile full-path="${path}" media-type="${type}"/>`;
const entries = (...e: string[]) => new Set(e);

describe('locateEpubRootfiles（EPUB の container.xml から本体のパッケージを探す）', () => {
  it('標準の container.xml: パッケージ（OPF）のパスを返す', () => {
    expect(locateEpubRootfiles(container(rf('OEBPS/content.opf')), entries('OEBPS/content.opf', 'mimetype'))).toEqual(['OEBPS/content.opf']);
  });
  it('複数のパッケージ（複数レンディション）を順に返す', () => {
    expect(locateEpubRootfiles(container(rf('a/one.opf'), rf('b/two.opf')), entries('a/one.opf', 'b/two.opf'))).toEqual(['a/one.opf', 'b/two.opf']);
  });
  it('パーセントエンコードされた日本語のパスを戻して、アーカイブの中の名前と照合する', () => {
    expect(locateEpubRootfiles(container(rf('OEBPS/%E6%9C%AC.opf')), entries('OEBPS/本.opf'))).toEqual(['OEBPS/本.opf']);
  });
  it('危険なパス（.. ・ 絶対パス・%2F・バックスラッシュ・コロン・クエリ・.・空の要素）は SyntaxError', () => {
    for (const p of ['../evil.opf', 'a/../b.opf', '/abs.opf', 'a%2Fb.opf', 'a%5Cb.opf', 'a\\b.opf', 'C:/x.opf', 'a.opf?x=1', 'a.opf#f', './a.opf', 'a//b.opf'])
      expect(() => locateEpubRootfiles(container(rf(p)), entries(p, decodeURIComponent(p.replace(/%2f|%5c/gi, '')))), p).toThrow(SyntaxError);
  });
  it('アーカイブに存在しないパス・重複・パッケージが 1 つもない・メディアタイプ違いは SyntaxError', () => {
    expect(() => locateEpubRootfiles(container(rf('missing.opf')), entries('other.opf'))).toThrow(SyntaxError);
    expect(() => locateEpubRootfiles(container(rf('a.opf'), rf('a.opf')), entries('a.opf'))).toThrow(SyntaxError);
    expect(() => locateEpubRootfiles(container(), entries('a.opf'))).toThrow(SyntaxError);
    expect(() => locateEpubRootfiles(container(rf('a.opf', 'text/plain')), entries('a.opf'))).toThrow(SyntaxError);
  });
  it('container の名前空間・バージョン・rootfiles の数が違えば SyntaxError', () => {
    const wrongNs = container(rf('a.opf')).replace(NS, 'urn:other');
    expect(() => locateEpubRootfiles(wrongNs, entries('a.opf'))).toThrow();
    expect(() => locateEpubRootfiles(container(rf('a.opf')).replace('<container version="1.0"', '<container version="2.0"'), entries('a.opf'))).toThrow(SyntaxError);
    const twoGroups = `<container version="1.0" xmlns="${NS}"><rootfiles>${rf('a.opf')}</rootfiles><rootfiles>${rf('b.opf')}</rootfiles></container>`;
    expect(() => locateEpubRootfiles(twoGroups, entries('a.opf', 'b.opf'))).toThrow(SyntaxError);
    expect(() => locateEpubRootfiles('<root/>', entries('a.opf'))).toThrow();
  });
});
