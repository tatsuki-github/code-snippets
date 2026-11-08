/** ロールベースのアクセス制御（RBAC）。権限は "resource:action"。許可されていないものは常に拒否（deny by default）。 */
export type Permission = string; // 例: 'post:read' / 'post:*' / '*'
export type RoleDefinition = { permissions: Permission[]; inherits?: string[] };
export type RoleMap = Record<string, RoleDefinition>;

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(public readonly permission: Permission) {
    super(`forbidden: ${permission}`);
    this.name = 'ForbiddenError';
  }
}

/** ロール継承を展開して権限の集合にする。循環継承や未定義ロールは例外にする（設定ミスの早期発見）。 */
export function resolvePermissions(roles: RoleMap, roleNames: readonly string[]): Set<Permission> {
  const out = new Set<Permission>();
  const walk = (name: string, trail: string[]) => {
    const def = Object.hasOwn(roles, name) ? roles[name] : undefined; // 'constructor' などの継承プロパティを役割とみなさない
    if (!def) throw new Error(`unknown role: ${name}`);
    if (trail.includes(name)) throw new Error(`circular role inheritance: ${[...trail, name].join(' -> ')}`);
    for (const p of def.permissions) out.add(p);
    for (const parent of def.inherits ?? []) walk(parent, [...trail, name]);
  };
  for (const r of roleNames) walk(r, []);
  return out;
}

function matches(granted: Permission, wanted: Permission): boolean {
  if (granted === '*' || granted === wanted) return true;
  if (granted.endsWith(':*')) return wanted.startsWith(granted.slice(0, -1));
  return false;
}

export function createAuthorizer(roles: RoleMap) {
  const cache = new Map<string, Set<Permission>>();
  const permsOf = (roleNames: readonly string[]) => {
    const k = [...roleNames].sort().join(',');
    let p = cache.get(k);
    if (!p) cache.set(k, (p = resolvePermissions(roles, roleNames)));
    return p;
  };
  const can = (roleNames: readonly string[], wanted: Permission): boolean => {
    if (!/^[\w-]+:[\w-]+$/.test(wanted)) throw new Error(`invalid permission: ${wanted}`);
    for (const g of permsOf(roleNames)) if (matches(g, wanted)) return true;
    return false;
  };
  return {
    can,
    assert(roleNames: readonly string[], wanted: Permission): void {
      if (!can(roleNames, wanted)) throw new ForbiddenError(wanted);
    },
    /** 自分のリソースは "resource:action"、他人のリソースは "resource:action-any" が必要（例: post:update / post:update-any）。 */
    canOnResource(roleNames: readonly string[], resource: string, action: string, ownerId: string, userId: string): boolean {
      return can(roleNames, ownerId === userId ? `${resource}:${action}` : `${resource}:${action}-any`);
    },
  };
}
