import { describe, expect, it } from 'vitest';
import { indexCdaDocument } from './cdaDocumentIndex';

const doc = (body: string, ns = 'urn:hl7-org:v3', root = 'ClinicalDocument') => `<${root} xmlns="${ns}">${body}</${root}>`;
const GOOD = '<id root="2.16.840.1.113883.19" extension="DOC-1"/><code code="34133-9" codeSystem="2.16.840.1.113883.6.1"/><effectiveTime value="20260101120000+0900"/>';

describe('cdaDocumentIndex', () => {
  it('CDA 文書の、識別子・文書種別コード・コード体系・作成日時を取り出す', () => {
    expect(indexCdaDocument(doc(GOOD))).toEqual({ id: { root: '2.16.840.1.113883.19', extension: 'DOC-1' }, code: '34133-9', codeSystem: '2.16.840.1.113883.6.1', effectiveTime: '20260101120000+0900' });
  });
  it('識別子の extension が無ければ null。日時は年だけ・秒の小数つきも可', () => {
    expect(indexCdaDocument(doc(GOOD.replace(' extension="DOC-1"', ''))).id.extension).toBeNull();
    expect(indexCdaDocument(doc(GOOD.replace('20260101120000+0900', '2026'))).effectiveTime).toBe('2026');
    expect(indexCdaDocument(doc(GOOD.replace('20260101120000+0900', '20260101120000.123'))).effectiveTime).toBe('20260101120000.123');
  });
  it('形式の違う日時・コードや識別子の欠落は拒否する', () => {
    expect(() => indexCdaDocument(doc(GOOD.replace('20260101120000+0900', 'yesterday')))).toThrow('Invalid CDA document metadata');
    expect(() => indexCdaDocument(doc(GOOD.replace('code="34133-9" ', '')))).toThrow('Invalid CDA document metadata');
    expect(() => indexCdaDocument(doc(GOOD.replace('root="2.16.840.1.113883.19" ', '')))).toThrow('Invalid CDA document metadata');
  });
  it('必須の要素が無い・複数ある場合は拒否する', () => {
    expect(() => indexCdaDocument(doc('<id root="1"/>'))).toThrow('Expected one CDA');
    expect(() => indexCdaDocument(doc(GOOD + '<id root="2"/>'))).toThrow('Expected one CDA id');
  });
  it('CDA の名前空間・ルート要素でなければ拒否する', () => {
    expect(() => indexCdaDocument(doc(GOOD, 'urn:other'))).toThrow('Expected CDA ClinicalDocument');
    expect(() => indexCdaDocument(doc(GOOD, 'urn:hl7-org:v3', 'Other'))).toThrow('Expected CDA ClinicalDocument');
  });
});
