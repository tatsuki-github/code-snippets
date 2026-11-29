import { describe, expect, it } from 'vitest';
import { inspectOaiHarvestPage } from './oaiPmhHarvest';

const NS = 'http://www.openarchives.org/OAI/2.0/';
const EP = 'https://repo.example.org/oai';
const rec = (id: string, date = '2026-01-01', opts: { deleted?: boolean; metadata?: boolean } = {}) =>
  `<record><header${opts.deleted ? ' status="deleted"' : ''}><identifier>${id}</identifier><datestamp>${date}</datestamp></header>${(opts.metadata ?? !opts.deleted) ? '<metadata><dc>x</dc></metadata>' : ''}</record>`;
const page = (body: string, extra = '') => `<OAI-PMH xmlns="${NS}"><responseDate>2026-01-01T00:00:00Z</responseDate>${extra}<ListRecords>${body}</ListRecords></OAI-PMH>`;

describe('oaiPmhHarvest', () => {
  it('レコードの識別子・日付・削除の有無と、続きの取得先（resumptionToken）を読む', () => {
    const r = inspectOaiHarvestPage(page(rec('oai:x:1') + rec('oai:x:2', '2026-01-02T00:00:00Z', { deleted: true }) + '<resumptionToken>tok123</resumptionToken>'), EP);
    expect(r.records).toEqual([{ id: 'oai:x:1', datestamp: '2026-01-01', deleted: false }, { id: 'oai:x:2', datestamp: '2026-01-02T00:00:00Z', deleted: true }]);
    expect(r.token).toBe('tok123');
    expect(r.nextUrl).toBe('https://repo.example.org/oai?verb=ListRecords&resumptionToken=tok123');
  });
  it('続きが無ければ（トークンが無い・空）token も nextUrl も null', () => {
    expect(inspectOaiHarvestPage(page(rec('a')), EP)).toMatchObject({ token: null, nextUrl: null });
    expect(inspectOaiHarvestPage(page(rec('a') + '<resumptionToken/>'), EP)).toMatchObject({ token: null, nextUrl: null });
  });
  it('トークンの特殊文字は URL エンコードして、元の接続先の https を保つ', () => {
    expect(inspectOaiHarvestPage(page(rec('a') + '<resumptionToken>a b/c&amp;d</resumptionToken>'), EP).nextUrl).toBe('https://repo.example.org/oai?verb=ListRecords&resumptionToken=a+b%2Fc%26d');
  });
  it('エラー応答・ListRecords が無い／複数・トークンが複数のページは拒否する', () => {
    expect(() => inspectOaiHarvestPage(page(rec('a'), '<error code="noRecordsMatch">none</error>'), EP)).toThrow('Invalid or failed OAI-PMH');
    expect(() => inspectOaiHarvestPage(`<OAI-PMH xmlns="${NS}"></OAI-PMH>`, EP)).toThrow('Expected one OAI-PMH ListRecords');
    expect(() => inspectOaiHarvestPage(page(rec('a') + '<resumptionToken>1</resumptionToken><resumptionToken>2</resumptionToken>'), EP)).toThrow('Invalid OAI-PMH resumptionToken');
  });
  it('レコードの不備（識別子の重複・形式違いの日付・削除なのにメタデータあり・通常なのにメタデータなし・未知の状態）は拒否する', () => {
    expect(() => inspectOaiHarvestPage(page(rec('a') + rec('a')), EP)).toThrow('Invalid OAI-PMH record');
    expect(() => inspectOaiHarvestPage(page(rec('a', '2026/01/01')), EP)).toThrow('Invalid OAI-PMH record');
    expect(() => inspectOaiHarvestPage(page(rec('a', '2026-01-01', { deleted: true, metadata: true })), EP)).toThrow('Invalid OAI-PMH record');
    expect(() => inspectOaiHarvestPage(page(rec('a', '2026-01-01', { metadata: false })), EP)).toThrow('Invalid OAI-PMH record');
    expect(() => inspectOaiHarvestPage(page(rec('a').replace('<header>', '<header status="held">')), EP)).toThrow('Invalid OAI-PMH record');
  });
  it('接続先が https でない・クエリやフラグメントつき・資格情報つきなら拒否する', () => {
    for (const ep of ['http://repo.example.org/oai', EP + '?verb=x', EP + '#f', 'https://u:p@repo.example.org/oai'])
      expect(() => inspectOaiHarvestPage(page(rec('a')), ep), ep).toThrow('Invalid OAI-PMH endpoint');
  });
});
