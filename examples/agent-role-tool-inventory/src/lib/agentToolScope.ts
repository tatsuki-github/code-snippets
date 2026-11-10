type ToolRule = { name: string; roles: string[]; scopes: string[]; effect: 'read' | 'write' };

export function selectAgentToolScope(catalog: readonly ToolRule[], actor: { role: string; scopes: ReadonlySet<string>; allowWrites: boolean }) {
  const seen = new Set<string>();
  return catalog.flatMap((tool) => {
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(tool.name) || seen.has(tool.name) ||
        !['read', 'write'].includes(tool.effect) || !Array.isArray(tool.roles) || !tool.roles.length ||
        !Array.isArray(tool.scopes) || tool.scopes.some((scope) => !scope)) throw new TypeError('Invalid agent tool policy');
    seen.add(tool.name);
    if (!tool.roles.includes(actor.role) || !tool.scopes.every((scope) => actor.scopes.has(scope)) ||
        (tool.effect === 'write' && actor.allowWrites !== true)) return [];
    return [{ name: tool.name, approval: tool.effect === 'write' }];
  });
}
