import { describe, expect, it } from 'vitest';
import { planFhirBulkDownloads } from './fhirBulkManifest';

const ORIGIN = 'https://bulk.example.com';
const allowed = new Set([ORIGIN]);
const manifest = (over = {}) => ({ transactionTime: '2026-01-01T00:00:00Z', requiresAccessToken: true, output: [{ type: 'Patient', url: ORIGIN + '/f/1.ndjson' }], error: [], ...over });

describe('fhirBulkManifest', () => {
  it('許可された接続先のファイルだけをダウンロード計画にする。アクセストークンが必要なら bearer 付き', () => {
    expect(planFhirBulkDownloads(manifest(), allowed, allowed)).toEqual({ complete: true, output: [{ type: 'Patient', url: ORIGIN + '/f/1.ndjson', bearer: true }], errors: [] });
    expect(planFhirBulkDownloads(manifest({ requiresAccessToken: false }), allowed, new Set()).output[0]!.bearer).toBe(false);
  });
  it('エラーファイル（OperationOutcome）があれば complete=false。エラー側は OperationOutcome 以外を拒否する', () => {
    const r = planFhirBulkDownloads(manifest({ error: [{ type: 'OperationOutcome', url: ORIGIN + '/f/err.ndjson' }] }), allowed, allowed);
    expect(r.complete).toBe(false);
    expect(r.errors).toHaveLength(1);
    expect(() => planFhirBulkDownloads(manifest({ error: [{ type: 'Patient', url: ORIGIN + '/f/err.ndjson' }] }), allowed, allowed)).toThrow('Invalid FHIR export file');
  });
  it('許可されていない接続先・http・資格情報つき・フラグメントつき・重複した URL は拒否する（SSRF・トークンの流出を防ぐ）', () => {
    for (const url of ['https://evil.example.com/f/1', 'http://bulk.example.com/f/1', 'https://u:p@bulk.example.com/f/1', ORIGIN + '/f/1#x'])
      expect(() => planFhirBulkDownloads(manifest({ output: [{ type: 'Patient', url }] }), allowed, allowed), url).toThrow('Untrusted or duplicate');
    const dup = { type: 'Patient', url: ORIGIN + '/f/1.ndjson' };
    expect(() => planFhirBulkDownloads(manifest({ output: [dup, dup] }), allowed, allowed)).toThrow('Untrusted or duplicate');
  });
  it('トークンが必要なのに、トークンを送ってよい接続先でなければ拒否する', () => {
    expect(() => planFhirBulkDownloads(manifest(), allowed, new Set())).toThrow('Untrusted or duplicate');
  });
  it('マニフェストの形式違い（タイムゾーンなしの時刻・配列でない出力）やリソース種別の形式違いは拒否する', () => {
    expect(() => planFhirBulkDownloads(manifest({ transactionTime: '2026-01-01T00:00:00' }), allowed, allowed)).toThrow('Invalid FHIR export manifest');
    expect(() => planFhirBulkDownloads(manifest({ output: 'x' }), allowed, allowed)).toThrow(TypeError);
    expect(() => planFhirBulkDownloads(manifest({ output: [{ type: 'patient', url: ORIGIN + '/f/1' }] }), allowed, allowed)).toThrow('Invalid FHIR export file');
  });
});
