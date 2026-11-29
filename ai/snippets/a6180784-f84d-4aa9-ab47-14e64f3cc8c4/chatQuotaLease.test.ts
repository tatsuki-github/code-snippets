import { describe, expect, it } from 'vitest';
import { updateChatQuota } from './chatQuotaLease';

type Q = Parameters<typeof updateChatQuota>[0];
const q = (o: Partial<Q> = {}): Q => ({ limit: 1000, used: 0, leases: [], ...o });

describe('updateChatQuota（先に確保して、あとで実績で精算する枠）', () => {
  it('確保（reserve）: 残りに収まれば reserved。確保中の分は残りから引かれる', () => {
    const r1 = updateChatQuota(q(), { kind: 'reserve', id: 'a', tokens: 600 });
    expect(r1.kind).toBe('reserved');
    expect(r1.quota.leases).toEqual([{ id: 'a', reserved: 600, actual: null }]);
    expect(updateChatQuota(r1.quota, { kind: 'reserve', id: 'b', tokens: 400 }).kind).toBe('reserved'); // ちょうど 1,000
    expect(updateChatQuota(r1.quota, { kind: 'reserve', id: 'b', tokens: 401 }).kind).toBe('limited');
  });
  it('limited のときは枠を変えない（確保しない）', () => {
    const base = q({ used: 900 });
    const r = updateChatQuota(base, { kind: 'reserve', id: 'a', tokens: 200 });
    expect(r).toEqual({ kind: 'limited', quota: base });
  });
  it('精算（settle）: 実績を used に足し、確保を実績で確定する。確保より少なく使えば残りが戻る', () => {
    const reserved = updateChatQuota(q(), { kind: 'reserve', id: 'a', tokens: 600 }).quota;
    const settled = updateChatQuota(reserved, { kind: 'settle', id: 'a', tokens: 250 });
    expect(settled.kind).toBe('settled');
    expect(settled.quota.used).toBe(250);
    expect(settled.quota.leases[0]).toEqual({ id: 'a', reserved: 600, actual: 250 });
    // 精算済みの確保は残りから引かれない: 1,000 - 250 = 750 を確保できる
    expect(updateChatQuota(settled.quota, { kind: 'reserve', id: 'b', tokens: 750 }).kind).toBe('reserved');
    expect(updateChatQuota(settled.quota, { kind: 'reserve', id: 'b', tokens: 751 }).kind).toBe('limited');
  });
  it('再送（重複）: 同じ確保・同じ精算の 2 回目は duplicate で、二重に数えない', () => {
    const r1 = updateChatQuota(q(), { kind: 'reserve', id: 'a', tokens: 100 });
    expect(updateChatQuota(r1.quota, { kind: 'reserve', id: 'a', tokens: 100 }).kind).toBe('duplicate');
    const s1 = updateChatQuota(r1.quota, { kind: 'settle', id: 'a', tokens: 80 });
    const s2 = updateChatQuota(s1.quota, { kind: 'settle', id: 'a', tokens: 80 });
    expect(s2.kind).toBe('duplicate');
    expect(s2.quota.used).toBe(80);
  });
  it('矛盾する再送（同じ id で枚数が違う）・未確保の精算は TypeError', () => {
    const r1 = updateChatQuota(q(), { kind: 'reserve', id: 'a', tokens: 100 });
    expect(() => updateChatQuota(r1.quota, { kind: 'reserve', id: 'a', tokens: 101 })).toThrow(TypeError);
    expect(() => updateChatQuota(q(), { kind: 'settle', id: 'zzz', tokens: 1 })).toThrow(TypeError);
    const s1 = updateChatQuota(r1.quota, { kind: 'settle', id: 'a', tokens: 80 });
    expect(() => updateChatQuota(s1.quota, { kind: 'settle', id: 'a', tokens: 81 })).toThrow(TypeError);
  });
  it('実績が確保を超えても記録する（used に加算）。確保 0・負・非整数は TypeError', () => {
    const r1 = updateChatQuota(q(), { kind: 'reserve', id: 'a', tokens: 100 });
    expect(updateChatQuota(r1.quota, { kind: 'settle', id: 'a', tokens: 300 }).quota.used).toBe(300);
    for (const tokens of [0, -1, 1.5]) expect(() => updateChatQuota(q(), { kind: 'reserve', id: 'a', tokens }), String(tokens)).toThrow(TypeError);
    expect(() => updateChatQuota(q(), { kind: 'reserve', id: '', tokens: 1 })).toThrow(TypeError);
  });
  it('不正な枠・リース（重複 id・確保 0）は TypeError。元のオブジェクトは変えない', () => {
    expect(() => updateChatQuota(q({ limit: -1 }), { kind: 'reserve', id: 'a', tokens: 1 })).toThrow(TypeError);
    expect(() => updateChatQuota(q({ leases: [{ id: 'x', reserved: 1, actual: null }, { id: 'x', reserved: 1, actual: null }] }), { kind: 'reserve', id: 'a', tokens: 1 })).toThrow(TypeError);
    expect(() => updateChatQuota(q({ leases: [{ id: 'x', reserved: 0, actual: null }] }), { kind: 'reserve', id: 'a', tokens: 1 })).toThrow(TypeError);
    const base = q();
    updateChatQuota(base, { kind: 'reserve', id: 'a', tokens: 10 });
    expect(base.leases).toEqual([]);
  });
});
