import { describe, expect, it } from 'vitest';
import { accessibleNodes, can, effectiveLevel, validateTree, wouldCreateCycle, type Entry, type Node } from '../scripts/catalog/biz-library/aclInherit';

const nodes: Node[] = [{ id: 'root', parentId: null }, { id: 'keiri', parentId: 'root', inherit: false }, { id: 'keiri2026', parentId: 'keiri' }, { id: 'eigyo', parentId: 'root' }, { id: 'eigyo-memo', parentId: 'eigyo' }];
const acl: Entry[] = [
  { nodeId: 'root', principal: 'group:all', allow: 'view' }, { nodeId: 'keiri', principal: 'group:finance', allow: 'edit' },
  { nodeId: 'eigyo', principal: 'user:u7', allow: 'manage' }, { nodeId: 'eigyo-memo', principal: 'group:all', deny: 'view' },
];
const L = (who: string[], id: string, a = acl, n = nodes) => effectiveLevel(n, a, who, id).level;
const staff = ['user:u2', 'group:all']; const fin = ['user:u1', 'group:all', 'group:finance'];

describe('継承', () => {
  it('親の権限を引き継ぐ。継承を切ったフォルダは、全社員の閲覧が届かず、経理部だけが編集できる(その子も同じ)', () => {
    expect([L(staff, 'root'), L(staff, 'eigyo'), L(staff, 'keiri'), L(staff, 'keiri2026')]).toEqual(['view', 'view', 'none', 'none']);
    expect([L(fin, 'keiri'), L(fin, 'keiri2026'), L(fin, 'eigyo')]).toEqual(['edit', 'edit', 'view']);
  });
  it('許可は積み上がる(継承した view に edit を足す)。上の段階は下を含む(can)', () => {
    const e = effectiveLevel(nodes, acl, ['user:u7', 'group:all'], 'eigyo'); // root で group:all の view、eigyo で u7 に manage → 高いほう
    expect(e.level).toBe('manage');
    expect([can(e, 'view'), can(e, 'edit'), can(e, 'delete'), can(e, 'manage')]).toEqual([true, true, true, true]);
    expect(L(['user:u7', 'group:all'], 'eigyo-memo')).toBe('none'); // 子の拒否(group:all の deny view)は、継承した許可より具体的なので勝つ。u7 に許可し直すには eigyo-memo で allow する
    const v = effectiveLevel(nodes, acl, staff, 'root'); expect([can(v, 'view'), can(v, 'edit')]).toEqual([true, false]); expect(can(v, 'none')).toBe(false);
  });
  it('拒否: deny view は「view 以上」を禁止なので全部閉じる。deny edit は view まで残す。同じノードでは許可より拒否が勝つ', () => {
    expect(L(staff, 'eigyo-memo')).toBe('none');
    const a2: Entry[] = [{ nodeId: 'root', principal: 'group:all', allow: 'edit' }, { nodeId: 'eigyo', principal: 'user:u2', deny: 'edit' }];
    expect([L(staff, 'root', a2), L(staff, 'eigyo', a2), L(staff, 'eigyo-memo', a2)]).toEqual(['edit', 'view', 'view']);
    const a3: Entry[] = [{ nodeId: 'root', principal: 'group:all', allow: 'manage', deny: 'delete' }]; // 同じノードに両方 → 拒否が勝つ(delete 以上を禁止 = edit)
    expect(L(staff, 'root', a3)).toBe('edit');
  });
  it('親の拒否を、より具体的な子の許可で上書きできる(子では許可が有効)', () => {
    const a: Entry[] = [{ nodeId: 'root', principal: 'group:all', allow: 'edit' }, { nodeId: 'eigyo', principal: 'group:all', deny: 'view' }, { nodeId: 'eigyo-memo', principal: 'user:u2', allow: 'view' }];
    expect([L(staff, 'eigyo', a), L(staff, 'eigyo-memo', a)]).toEqual(['none', 'view']);
  });
  it('理由(どのノードのどの設定で決まったか)を返す', () => {
    const e = effectiveLevel(nodes, acl, staff, 'keiri2026');
    expect(e.reasons).toEqual([{ nodeId: 'keiri', principal: '', kind: 'inherit_break' }]);
    expect(effectiveLevel(nodes, acl, fin, 'keiri2026').reasons).toEqual([{ nodeId: 'keiri', principal: '', kind: 'inherit_break' }, { nodeId: 'keiri', principal: 'group:finance', kind: 'allow', level: 'edit' }]);
  });
  it('入力の誤りは例外: 存在しないノード・ループ・存在しない親・不正な段階', () => {
    expect(() => effectiveLevel(nodes, acl, staff, 'zz')).toThrow(/unknown node/);
    expect(() => effectiveLevel([{ id: 'a', parentId: 'b' }, { id: 'b', parentId: 'a' }], [], staff, 'a')).toThrow(/invalid tree/);
    expect(() => effectiveLevel([{ id: 'a', parentId: 'x' }], [], staff, 'a')).toThrow(/invalid tree/);
    expect(() => effectiveLevel(nodes, [{ nodeId: 'root', principal: 'group:all', allow: 'owner' as never }], staff, 'root')).toThrow(/invalid level/);
  });
});

describe('accessibleNodes', () => {
  it('権限のあるノードだけ。includeTraverse なら、権限のある子孫への通り道の祖先を traverseOnly で含める', () => {
    const only: Entry[] = [{ nodeId: 'keiri2026', principal: 'user:u9', allow: 'view' }];
    expect(accessibleNodes(nodes, only, ['user:u9']).map((n) => n.id)).toEqual(['keiri2026']);
    expect(accessibleNodes(nodes, only, ['user:u9'], { includeTraverse: true })).toEqual([{ id: 'root', level: 'none', traverseOnly: true }, { id: 'keiri', level: 'none', traverseOnly: true }, { id: 'keiri2026', level: 'view', traverseOnly: false }]);
    expect(accessibleNodes(nodes, acl, fin).map((n) => n.id)).toEqual(['root', 'keiri', 'keiri2026', 'eigyo', 'eigyo-memo'].filter((id) => id !== 'eigyo-memo'));
  });
  it('最低の段階で絞る(edit 以上)。誰の設定にも当たらなければ空', () => {
    expect(accessibleNodes(nodes, acl, fin, { min: 'edit' }).map((n) => n.id)).toEqual(['keiri', 'keiri2026']);
    expect(accessibleNodes(nodes, acl, ['user:nobody']).map((n) => n.id)).toEqual([]);
  });
});

describe('validateTree / wouldCreateCycle', () => {
  it('重複 ID・存在しない親・ループ・深すぎる階層を検出', () => {
    expect(validateTree(nodes)).toEqual([]);
    expect(validateTree([{ id: 'a', parentId: null }, { id: 'a', parentId: null }])).toEqual(['重複した ID: a']);
    expect(validateTree([{ id: 'a', parentId: 'zz' }])).toEqual(['存在しない親: a → zz']);
    expect(validateTree([{ id: 'a', parentId: 'b' }, { id: 'b', parentId: 'a' }])[0]).toContain('ループ');
    const deep: Node[] = Array.from({ length: 70 }, (_, i) => ({ id: `n${i}`, parentId: i === 0 ? null : `n${i - 1}` })); expect(validateTree(deep).some((e) => e.includes('深すぎる'))).toBe(true);
  });
  it('自分自身・自分の子孫の下へ移動するとループ。ルートへの移動・無関係なフォルダへの移動は可', () => {
    expect([wouldCreateCycle(nodes, 'keiri', 'keiri'), wouldCreateCycle(nodes, 'keiri', 'keiri2026'), wouldCreateCycle(nodes, 'keiri', null), wouldCreateCycle(nodes, 'keiri2026', 'eigyo'), wouldCreateCycle(nodes, 'root', 'eigyo-memo')]).toEqual([true, true, false, false, true]);
  });
});
