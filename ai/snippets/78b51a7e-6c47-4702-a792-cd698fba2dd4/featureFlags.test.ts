import { describe, expect, it } from 'vitest';
import { bucketOf, evaluateAll, evaluateFlag, matches, validateFlag, type FlagDefinition } from './featureFlags';

const base: FlagDefinition<'on' | 'off' | 'b'> = { key: 'f', enabled: true, variants: ['on', 'off', 'b'], defaultVariant: 'off', offVariant: 'off' };

describe('evaluateFlag', () => {
  it('緊急停止 > 個別指定（利用者 > テナント）> ルール > 割合 > 既定 の順で決まる', () => {
    const f: typeof base = { ...base, overrides: { users: { u1: 'b' }, tenants: { t1: 'on' } }, rules: [{ id: 'beta', when: [{ attr: 'beta', op: 'eq', value: true }], variant: 'on' }], rollout: { b: 100 } };
    expect(evaluateFlag({ ...f, enabled: false }, { key: 'u1' })).toEqual({ variant: 'off', reason: 'disabled' });
    expect(evaluateFlag(f, { key: 'u1', tenantId: 't1' })).toEqual({ variant: 'b', reason: 'user_override' });
    expect(evaluateFlag(f, { key: 'u2', tenantId: 't1' })).toEqual({ variant: 'on', reason: 'tenant_override' });
    expect(evaluateFlag(f, { key: 'u2', attributes: { beta: true } })).toEqual({ variant: 'on', reason: 'rule:beta' });
    expect(evaluateFlag(f, { key: 'u2' })).toEqual({ variant: 'b', reason: 'rollout' });
    expect(evaluateFlag(base, { key: 'u2' })).toEqual({ variant: 'off', reason: 'default' });
    // variants に無い値の指定は無視して次の段階へ
    expect(evaluateFlag({ ...base, overrides: { users: { u: 'zzz' as 'on' } } }, { key: 'u' }).reason).toBe('default');
  });

  it('割合はほぼ指定どおりに分かれ、割合を増やしても入っていた人は外れない', () => {
    const users = Array.from({ length: 20000 }, (_, i) => `user-${i}`);
    const on = (pct: number) => new Set(users.filter((u) => evaluateFlag({ ...base, rollout: { on: pct } }, { key: u }).variant === 'on'));
    const ten = on(10);
    const thirty = on(30);
    expect(ten.size / users.length).toBeGreaterThan(0.09);
    expect(ten.size / users.length).toBeLessThan(0.11);
    expect(thirty.size / users.length).toBeGreaterThan(0.28);
    expect([...ten].every((u) => thirty.has(u))).toBe(true);
    // フラグが違えば別の人が選ばれる（いつも同じ人だけが実験対象にならない）
    const other = new Set(users.filter((u) => evaluateFlag({ ...base, key: 'g', rollout: { on: 10 } }, { key: u }).variant === 'on'));
    expect([...ten].filter((u) => other.has(u)).length / ten.size).toBeLessThan(0.2);
    expect(bucketOf('f', 'x')).toBe(bucketOf('f', 'x'));
    expect(evaluateFlag({ ...base, rollout: { on: 0.01 } }, { key: 'nobody' }).variant).toMatch(/on|off/);
  });
});

describe('matches', () => {
  const ctx = { key: 'u', tenantId: 't9', attributes: { plan: 'pro', seats: 12, roles: ['admin', 'billing'], version: 'v2.10.0' } };
  it('演算子と、属性が無いときの扱い', () => {
    expect(matches({ attr: 'plan', op: 'in', values: ['pro', 'ent'] }, ctx)).toBe(true);
    expect(matches({ attr: 'roles', op: 'in', values: ['billing'] }, ctx)).toBe(true);
    expect(matches({ attr: 'roles', op: 'notIn', values: ['owner'] }, ctx)).toBe(true);
    expect(matches({ attr: 'roles', op: 'contains', value: 'admin' }, ctx)).toBe(true);
    expect(matches({ attr: 'seats', op: 'gte', value: 12 }, ctx)).toBe(true);
    expect(matches({ attr: 'seats', op: 'gt', value: 12 }, ctx)).toBe(false);
    expect(matches({ attr: 'plan', op: 'gte', value: 1 }, ctx)).toBe(false);
    expect(matches({ attr: 'version', op: 'semverGte', value: '2.9.0' }, ctx)).toBe(true); // 2.10 > 2.9（文字列比較ではない）
    expect(matches({ attr: 'version', op: 'semverGte', value: '2.10.1' }, ctx)).toBe(false);
    expect(matches({ attr: 'tenantId', op: 'eq', value: 't9' }, ctx)).toBe(true);
    expect(matches({ attr: 'country', op: 'eq', value: 'JP' }, ctx)).toBe(false);
    expect(matches({ attr: 'country', op: 'neq', value: 'JP' }, ctx)).toBe(true);
  });
});

describe('validateFlag / evaluateAll', () => {
  it('定義の誤りを列挙する', () => {
    expect(validateFlag(base)).toEqual([]);
    const bad = validateFlag({ ...base, key: 'Bad Key', defaultVariant: 'x' as 'on', rollout: { on: 70, b: 40 }, rules: [{ id: 'r', when: [] }, { id: 'r', when: [], variant: 'nope' }], overrides: { users: { u: 'q' } } });
    expect(bad.join('\n')).toMatch(/key は/);
    expect(bad.join('\n')).toMatch(/defaultVariant "x"/);
    expect(bad.join('\n')).toMatch(/合計が 100 を超えています（110）/);
    expect(bad.join('\n')).toMatch(/rule:r: variant か rollout が必要/);
    expect(bad.join('\n')).toMatch(/ルール ID "r" が重複/);
    expect(bad.join('\n')).toMatch(/overrides.users.u/);
  });
  it('まとめて評価し、未定義のフラグは fallback', () => {
    expect(evaluateAll([{ ...base, rollout: { on: 100 } }], { key: 'u' }, ['f', 'missing'])).toEqual({ f: { variant: 'on', reason: 'rollout' }, missing: { variant: 'off', reason: 'unknown_flag' } });
  });
});
