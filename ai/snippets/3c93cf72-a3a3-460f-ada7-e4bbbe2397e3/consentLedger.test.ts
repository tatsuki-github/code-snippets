import { describe, expect, it } from 'vitest';
import { ConsentError, ConsentLedger } from './consentLedger';

const terms = (version: string) => ({ document: 'terms', version, mandatory: true });
const ev = (v: string, at: string, action: 'accept' | 'withdraw' = 'accept', document = 'terms') => ({ userId: 'u1', document, version: v, action, at });

describe('consentLedger', () => {
  it('同意すると現行版で有効。未同意は null', () => {
    const l = new ConsentLedger();
    expect(l.acceptedVersion('u1', 'terms')).toBeNull();
    l.record(ev('v1', '2026-01-01T00:00:00Z'));
    expect(l.acceptedVersion('u1', 'terms')).toBe('v1');
    expect(l.canProceed('u1', [terms('v1')])).toBe(true);
  });
  it('規約が改定されたら再同意が必要。任意の文書は進行を止めない', () => {
    const l = new ConsentLedger();
    l.record(ev('v1', '2026-01-01T00:00:00Z'));
    const req = [terms('v2'), { document: 'marketing', version: 'v1', mandatory: false }];
    expect(l.canProceed('u1', req)).toBe(false);
    expect(l.pending('u1', req).map((r) => r.document)).toEqual(['terms', 'marketing']);
    l.record(ev('v2', '2026-02-01T00:00:00Z'));
    expect(l.canProceed('u1', req)).toBe(true);
    expect(l.pending('u1', req).map((r) => r.document)).toEqual(['marketing']);
  });
  it('撤回すると未同意に戻る。再同意で復活。過去時点の状態も引ける', () => {
    const l = new ConsentLedger();
    l.record(ev('v1', '2026-01-01T00:00:00Z', 'accept', 'marketing'));
    l.record(ev('v1', '2026-03-01T00:00:00Z', 'withdraw', 'marketing'));
    expect(l.acceptedVersion('u1', 'marketing')).toBeNull();
    expect(l.acceptedVersion('u1', 'marketing', '2026-02-01T00:00:00Z')).toBe('v1');
    expect(l.acceptedVersion('u1', 'marketing', '2025-12-31T00:00:00Z')).toBeNull();
    l.record(ev('v1', '2026-04-01T00:00:00Z', 'accept', 'marketing'));
    expect(l.acceptedVersion('u1', 'marketing')).toBe('v1');
  });
  it('履歴は残り続ける（古い順）。利用者・文書ごとに独立', () => {
    const l = new ConsentLedger();
    l.record(ev('v1', '2026-01-01T00:00:00Z'));
    l.record({ ...ev('v1', '2026-01-02T00:00:00Z'), userId: 'u2' });
    l.record(ev('v2', '2026-02-01T00:00:00Z'));
    expect(l.history('u1').map((e) => e.version)).toEqual(['v1', 'v2']);
    expect(l.acceptedVersion('u2', 'terms')).toBe('v1');
    expect(l.acceptedVersion('u1', 'privacy')).toBeNull();
  });
  it('時刻が戻る記録・不正な記録は拒否。外から履歴を書き換えられない', () => {
    const l = new ConsentLedger();
    l.record(ev('v2', '2026-02-01T00:00:00Z'));
    expect(() => l.record(ev('v1', '2026-01-01T00:00:00Z'))).toThrow(ConsentError);
    expect(() => l.record(ev('', '2026-03-01T00:00:00Z'))).toThrow(ConsentError);
    expect(() => l.record(ev('v3', 'いつか'))).toThrow(ConsentError);
    l.history('u1')[0]!.version = 'tampered';
    expect(l.history('u1')[0]!.version).toBe('v2');
  });
});
