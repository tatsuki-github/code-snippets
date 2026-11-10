export type PointerResult = { found: true; value: unknown } | { found: false };

export function resolveJsonPointer(document: unknown, pointer: string): PointerResult {
  if (pointer === '') return { found: true, value: document };
  if (!pointer.startsWith('/') || /~(?![01])/.test(pointer)) throw new SyntaxError('Invalid JSON Pointer');
  let current = document;
  for (const raw of pointer.slice(1).split('/')) {
    const key = raw.replace(/~[01]/g, (escape) => escape === '~1' ? '/' : '~');
    if (Array.isArray(current)) {
      if (!/^(?:0|[1-9]\d*)$/.test(key)) return { found: false };
      const index = Number(key);
      if (index >= current.length || !Object.hasOwn(current, index)) return { found: false };
      current = current[index];
    } else if (typeof current === 'object' && current !== null && Object.hasOwn(current, key)) {
      current = (current as Record<string, unknown>)[key];
    } else return { found: false };
  }
  return { found: true, value: current };
}
