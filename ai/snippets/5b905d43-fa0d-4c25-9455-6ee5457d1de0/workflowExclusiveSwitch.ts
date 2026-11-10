import { resolveJsonPointer } from './jsonPointer';

type Value = null | boolean | number | string;
type Branch = { to: string; pointer: string; equals: Value };

export function chooseWorkflowBranch(document: unknown, cases: readonly Branch[], fallback: string) {
  const target = /^[A-Za-z][A-Za-z0-9_-]{0,60}$/;
  if (!target.test(fallback) || cases.length > 100) throw new TypeError('Invalid workflow branch policy');
  let matched: string | undefined;
  for (const rule of cases) {
    if (!target.test(rule.to) || (rule.equals !== null && !['string', 'boolean', 'number'].includes(typeof rule.equals)) ||
        (typeof rule.equals === 'number' && !Number.isFinite(rule.equals))) throw new TypeError('Invalid workflow branch rule');
    const result = resolveJsonPointer(document, rule.pointer);
    if (!result.found || result.value !== rule.equals) continue;
    if (matched) throw new TypeError('Ambiguous workflow branch');
    matched = rule.to;
  }
  return { to: matched ?? fallback, matched: matched !== undefined };
}
