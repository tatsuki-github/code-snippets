import { describe, expect, it } from 'vitest';
import { checkContainerRelease } from './containerReleaseProvenanceGate';

const digest = 'sha256:' + 'a'.repeat(64);
const evidence = (over = {}) => ({ digest, builder: 'ci-main', scanDigest: digest, scannedAt: 900, critical: 0, ...over });
const check = (e = evidence(), now = 1000) => checkContainerRelease(digest, e, ['ci-main'], now, 300);

describe('containerReleaseProvenanceGate', () => {
  it('ダイジェスト・ビルド元・スキャンの鮮度・重大な指摘がすべて問題なければ許可する', () => {
    expect(check()).toEqual({ allowed: true, reasons: [] });
  });
  it('ビルドやスキャンの対象が、出荷するダイジェストと違えば止める', () => {
    expect(check(evidence({ digest: 'sha256:' + 'b'.repeat(64) })).reasons).toEqual(['digest_mismatch']);
    expect(check(evidence({ scanDigest: 'sha256:' + 'b'.repeat(64) })).reasons).toEqual(['digest_mismatch']);
  });
  it('許可されていないビルド元・重大な脆弱性は止める', () => {
    expect(check(evidence({ builder: 'laptop' })).reasons).toEqual(['builder_not_allowed']);
    expect(check(evidence({ critical: 1 }))).toEqual({ allowed: false, reasons: ['critical_findings'] });
  });
  it('スキャンが古すぎる（ちょうどは可）・未来の時刻は止める', () => {
    expect(check(evidence({ scannedAt: 700 })).allowed).toBe(true);
    expect(check(evidence({ scannedAt: 699 })).reasons).toEqual(['scan_outdated']);
    expect(check(evidence({ scannedAt: 1001 })).reasons).toEqual(['scan_outdated']);
  });
  it('複数の問題はすべて理由に並べる', () => {
    expect(check(evidence({ builder: 'x', critical: 2, scannedAt: 0 })).reasons).toEqual(['builder_not_allowed', 'scan_outdated', 'critical_findings']);
  });
  it('形式の違うダイジェストや数値は例外', () => {
    expect(() => checkContainerRelease('latest', evidence(), ['ci-main'], 1000, 300)).toThrow(TypeError);
    expect(() => check(evidence({ critical: -1 }))).toThrow(TypeError);
    expect(() => checkContainerRelease(digest, evidence(), ['ci-main'], 1000, -1)).toThrow(TypeError);
  });
});
