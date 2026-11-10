
import { describe, expect, it } from 'vitest';
import { createAuthorizer, ForbiddenError } from './rbac';

describe('rbac', () => {
  const auth = createAuthorizer({ viewer: { permissions: ['post:read'] }, editor: { permissions: ['post:create', 'post:update'], inherits: ['viewer'] }, admin: { permissions: ['*'] }, mod: { permissions: ['comment:*'] } });
  it('継承・ワイルドカード・deny by default', () => {
    expect(auth.can(['editor'], 'post:read')).toBe(true);
    expect(auth.can(['editor'], 'post:delete')).toBe(false);
    expect(auth.can(['mod'], 'comment:delete')).toBe(true);
    expect(auth.can(['mod'], 'commentary:delete')).toBe(false); // プレフィックスの部分一致で許可されない
    expect(auth.can(['admin'], 'anything:goes')).toBe(true);
    expect(auth.can([], 'post:read')).toBe(false);
  });
  it('未知のロールや不正な権限名は例外（設定ミスを黙って許可/拒否しない）', () => {
    expect(() => auth.can(['ghost'], 'post:read')).toThrow(/unknown role/);
    expect(() => auth.can(['viewer'], 'bad permission')).toThrow(/invalid permission/);
    expect(() => createAuthorizer({ a: { permissions: [], inherits: ['b'] }, b: { permissions: [], inherits: ['a'] } }).can(['a'], 'x:y')).toThrow(/circular/);
  });
  it('assert は ForbiddenError(403)、リソース所有者判定', () => {
    try {
      auth.assert(['viewer'], 'post:create');
      throw new Error('should throw');
    } catch (e) {
      expect(e).toBeInstanceOf(ForbiddenError);
      expect((e as ForbiddenError).status).toBe(403);
    }
    expect(auth.canOnResource(['editor'], 'post', 'update', 'u1', 'u1')).toBe(true);
    expect(auth.canOnResource(['editor'], 'post', 'update', 'u1', 'u2')).toBe(false);
    expect(auth.canOnResource(['admin'], 'post', 'update', 'u1', 'u2')).toBe(true);
  });
});
