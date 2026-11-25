import { describe, expect, it } from 'vitest';
import { evaluate, filterAllowed, PolicyError, validatePolicy, type Policy } from './abacPolicy';

const policy: Policy = validatePolicy({
  version: 1,
  rules: [
    { id: 'deny-suspended', effect: 'deny', actions: ['*'], when: { attr: 'subject.suspended', op: 'eq', value: true }, description: '停止中の利用者' },
    { id: 'deny-outside-network', effect: 'deny', actions: ['doc:delete', 'doc:export'], when: { not: { attr: 'env.ip', op: 'cidr', value: ['10.0.0.0/8', '192.168.1.0/24'] } } },
    {
      id: 'read-same-dept',
      effect: 'allow',
      actions: ['doc:read'],
      resourceType: 'doc',
      when: {
        any: [
          { attr: 'resource.dept', op: 'eq', value: { ref: 'subject.dept' } },
          { attr: 'resource.visibility', op: 'eq', value: 'public' },
        ],
      },
    },
    {
      id: 'edit-own-draft',
      effect: 'allow',
      actions: ['doc:update'],
      resourceType: 'doc',
      when: {
        all: [
          { attr: 'resource.ownerId', op: 'eq', value: { ref: 'subject.id' } },
          { attr: 'resource.status', op: 'in', value: ['draft', 'rejected'] },
        ],
      },
    },
    {
      id: 'manager-all',
      effect: 'allow',
      actions: ['doc:*'],
      resourceType: 'doc',
      when: {
        all: [
          { attr: 'subject.roles', op: 'contains', value: 'manager' },
          { attr: 'resource.dept', op: 'eq', value: { ref: 'subject.dept' } },
          { attr: 'env.hour', op: 'between', value: [8, 20] },
        ],
      },
    },
    {
      id: 'approve-amount',
      effect: 'allow',
      actions: ['expense:approve'],
      when: {
        all: [
          { attr: 'resource.amount', op: 'lte', value: { ref: 'subject.approvalLimit' } },
          { attr: 'resource.applicantId', op: 'ne', value: { ref: 'subject.id' } },
        ],
      },
    },
  ],
});

const alice = { id: 'u1', dept: 'sales', roles: ['member'] };
const bob = { id: 'u2', dept: 'sales', roles: ['manager'] };
const doc = (o: object = {}) => ({ type: 'doc', id: 'd1', dept: 'sales', ownerId: 'u1', status: 'draft', visibility: 'internal', ...o });
const office = { ip: '10.1.2.3', hour: 10 };

describe('abacPolicy', () => {
  it('属性どうしの比較（自分の部署・自分の下書き）', () => {
    expect(evaluate(policy, { subject: alice, resource: doc(), action: 'doc:read', env: office })).toMatchObject({ allowed: true, matched: 'read-same-dept' });
    expect(evaluate(policy, { subject: alice, resource: doc({ dept: 'hr' }), action: 'doc:read' }).allowed).toBe(false);
    expect(evaluate(policy, { subject: alice, resource: doc({ dept: 'hr', visibility: 'public' }), action: 'doc:read' }).allowed).toBe(true);
    expect(evaluate(policy, { subject: alice, resource: doc(), action: 'doc:update' }).allowed).toBe(true);
    const r = evaluate(policy, { subject: alice, resource: doc({ status: 'published' }), action: 'doc:update' });
    expect(r).toMatchObject({ allowed: false, matched: null, reason: '許可の規則の条件を満たさない' });
    expect(r.trace.find((t) => t.rule === 'edit-own-draft')!.failed).toBe('resource.status="published" が in ["draft","rejected"] を満たさない');
  });
  it('拒否が優先（deny-overrides）', () => {
    const r = evaluate(policy, { subject: { ...bob, suspended: true }, resource: doc(), action: 'doc:read', env: office });
    expect(r).toMatchObject({ allowed: false, matched: 'deny-suspended', reason: '拒否の規則 deny-suspended に当たった（停止中の利用者）' });
    expect(evaluate(policy, { subject: bob, resource: doc(), action: 'doc:delete', env: { ip: '203.0.113.5', hour: 10 } })).toMatchObject({
      allowed: false,
      matched: 'deny-outside-network',
    });
    expect(evaluate(policy, { subject: bob, resource: doc(), action: 'doc:delete', env: office })).toMatchObject({ allowed: true, matched: 'manager-all' });
  });
  it('環境の属性（時間帯・ネットワーク）。属性が無いときは許可しない', () => {
    expect(evaluate(policy, { subject: bob, resource: doc(), action: 'doc:export', env: { ip: '192.168.1.200', hour: 22 } }).allowed).toBe(false);
    expect(evaluate(policy, { subject: bob, resource: doc(), action: 'doc:export', env: { ip: '192.168.2.1', hour: 10 } }).allowed).toBe(false);
    // env.ip が無い → cidr は外れ → not で「社外」と判定されて拒否（情報が無いときは安全側）
    expect(evaluate(policy, { subject: bob, resource: doc(), action: 'doc:delete', env: { hour: 10 } }).matched).toBe('deny-outside-network');
  });
  it('金額の上限と、自分の申請は自分で承認できない', () => {
    const boss = { id: 'm1', approvalLimit: 100_000 };
    expect(evaluate(policy, { subject: boss, resource: { amount: 50_000, applicantId: 'u1' }, action: 'expense:approve' }).allowed).toBe(true);
    expect(evaluate(policy, { subject: boss, resource: { amount: 150_000, applicantId: 'u1' }, action: 'expense:approve' }).allowed).toBe(false);
    expect(evaluate(policy, { subject: boss, resource: { amount: 1000, applicantId: 'm1' }, action: 'expense:approve' }).allowed).toBe(false);
    // 上限の属性が無い利用者は承認できない（undefined との比較で通さない）
    expect(evaluate(policy, { subject: { id: 'x' }, resource: { amount: 1, applicantId: 'u1' }, action: 'expense:approve' }).allowed).toBe(false);
    // 文字と数値は比べない
    expect(evaluate(policy, { subject: { id: 'x', approvalLimit: '999999' }, resource: { amount: 1, applicantId: 'u1' }, action: 'expense:approve' }).allowed).toBe(false);
  });
  it('当てはまる規則が無い操作は既定で拒否', () => {
    expect(evaluate(policy, { subject: bob, resource: doc(), action: 'user:delete' })).toMatchObject({
      allowed: false,
      reason: '操作 user:delete に当てはまる規則が無い（既定で拒否）',
    });
  });
  it('属性のパスで __proto__ などをたどらない', () => {
    const p = validatePolicy({ version: 1, rules: [{ id: 'r', effect: 'allow', actions: ['x'], when: { attr: 'subject.constructor', op: 'exists' } }] });
    expect(evaluate(p, { subject: {}, resource: {}, action: 'x' }).allowed).toBe(false);
  });
  it('filterAllowed', () => {
    const docs = [doc({ id: 'a' }), doc({ id: 'b', dept: 'hr' }), doc({ id: 'c', dept: 'hr', visibility: 'public' })];
    expect(filterAllowed(policy, alice, 'doc:read', docs).map((d) => d.id)).toEqual(['a', 'c']);
  });
  it('validatePolicy は壊れた規則を読み込まない', () => {
    expect(() => validatePolicy({ version: 2, rules: [] })).toThrow(PolicyError);
    expect(() =>
      validatePolicy({
        version: 1,
        rules: [
          { id: 'a', effect: 'allow', actions: ['x'] },
          { id: 'a', effect: 'allow', actions: ['y'] },
        ],
      }),
    ).toThrow(/重複/);
    expect(() => validatePolicy({ version: 1, rules: [{ id: 'a', effect: 'permit', actions: ['x'] }] })).toThrow(/effect/);
    expect(() => validatePolicy({ version: 1, rules: [{ id: 'a', effect: 'allow', actions: [] }] })).toThrow(/actions/);
    expect(() => validatePolicy({ version: 1, rules: [{ id: 'a', effect: 'allow', actions: ['x'], when: { attr: 'user.id', op: 'eq', value: 1 } }] })).toThrow(/attr/);
    expect(() => validatePolicy({ version: 1, rules: [{ id: 'a', effect: 'allow', actions: ['x'], when: { attr: 'subject.id', op: 'regex', value: '.*' } }] })).toThrow(/演算子/);
    expect(() => validatePolicy({ version: 1, rules: [{ id: 'a', effect: 'allow', actions: ['x'], when: { all: [] } }] })).toThrow(/空でない/);
  });
});
