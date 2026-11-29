import { describe, expect, it } from 'vitest';
import { checkFhirTransactionLinks } from './fhirTransactionLinks';

const P = 'urn:uuid:11111111-1111-1111-1111-111111111111';
const O = 'urn:uuid:22222222-2222-2222-2222-222222222222';
const entry = (fullUrl: string, resource: Record<string, unknown> & { resourceType: string }, over = {}) => ({ fullUrl, request: { method: 'POST', url: resource.resourceType }, resource, ...over });
const bundle = (entries: ReturnType<typeof entry>[], over = {}) => ({ resourceType: 'Bundle', type: 'transaction', entry: entries, ...over });

describe('fhirTransactionLinks', () => {
  it('エントリ間の urn:uuid の参照を洗い出す（入れ子・配列の中も）', () => {
    const r = checkFhirTransactionLinks(bundle([
      entry(P, { resourceType: 'Patient' }),
      entry(O, { resourceType: 'Observation', subject: { reference: P }, performer: [{ reference: P }], note: [{ author: { reference: P } }] }),
    ]));
    expect(r).toEqual([{ fullUrl: P, resourceType: 'Patient', references: [] }, { fullUrl: O, resourceType: 'Observation', references: [P] }]);
  });
  it('参照先がバンドル内に無い urn:uuid は拒否する（保存後に壊れた参照になる）', () => {
    expect(() => checkFhirTransactionLinks(bundle([entry(O, { resourceType: 'Observation', subject: { reference: P } })]))).toThrow('Dangling');
  });
  it('大文字小文字の違う UUID は同じものとみなす。通常の相対参照（Patient/1）は対象外', () => {
    const r = checkFhirTransactionLinks(bundle([
      entry(P, { resourceType: 'Patient' }),
      entry(O, { resourceType: 'Observation', subject: { reference: P.toUpperCase().replace('URN:UUID:', 'urn:uuid:') }, encounter: { reference: 'Encounter/9' } }),
    ]));
    expect(r[1]!.references).toEqual([P]);
  });
  it('fullUrl の重複・UUID でない fullUrl は拒否する', () => {
    expect(() => checkFhirTransactionLinks(bundle([entry(P, { resourceType: 'Patient' }), entry(P, { resourceType: 'Patient' })]))).toThrow('duplicate');
    expect(() => checkFhirTransactionLinks(bundle([entry('urn:uuid:not-a-uuid', { resourceType: 'Patient' })]))).toThrow(TypeError);
    expect(() => checkFhirTransactionLinks(bundle([entry('http://x/Patient/1', { resourceType: 'Patient' })]))).toThrow(TypeError);
  });
  it('POST 以外の操作・リソースの種類と request.url の食い違いは拒否する', () => {
    expect(() => checkFhirTransactionLinks(bundle([entry(P, { resourceType: 'Patient' }, { request: { method: 'PUT', url: 'Patient' } })]))).toThrow(TypeError);
    expect(() => checkFhirTransactionLinks(bundle([entry(P, { resourceType: 'Patient' }, { request: { method: 'POST', url: 'Observation' } })]))).toThrow(TypeError);
  });
  it('transaction の Bundle でなければ拒否する', () => {
    expect(() => checkFhirTransactionLinks(bundle([], { type: 'batch' }))).toThrow('Expected a FHIR transaction');
    expect(() => checkFhirTransactionLinks(bundle([], { resourceType: 'Patient' }))).toThrow(TypeError);
    expect(checkFhirTransactionLinks(bundle([]))).toEqual([]);
  });
});
