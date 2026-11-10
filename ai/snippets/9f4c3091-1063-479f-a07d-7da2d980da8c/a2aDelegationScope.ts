type Scalar = string | boolean | number | null;
type Policy = { target: string; fields: string[]; maxHops: number };

export function scopeA2ADelegation(path: readonly string[], payload: Record<string, unknown>, policy: Policy) {
  if (!policy.target || !Number.isSafeInteger(policy.maxHops) || policy.maxHops < 1 || policy.maxHops > 10 ||
      !path.length || path.some((id) => !id) || new Set(path).size !== path.length ||
      path.includes(policy.target) || path.length > policy.maxHops) throw new TypeError('Invalid A2A delegation path');
  if (new Set(policy.fields).size !== policy.fields.length) throw new TypeError('Invalid A2A delegation fields');
  const entries: [string, Scalar][] = [];
  for (const name of policy.fields) {
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name)) throw new TypeError('Invalid A2A delegation field');
    if (!Object.hasOwn(payload, name)) continue;
    const value = payload[name];
    if (value !== null && typeof value !== 'boolean' &&
        !(typeof value === 'string' && value.length <= 2000) && !(typeof value === 'number' && Number.isFinite(value))) {
      throw new TypeError('Unsafe delegated field value');
    }
    entries.push([name, value as Scalar]);
  }
  return { path: [...path, policy.target], fields: Object.fromEntries(entries) };
}
