type Entry = { name: string; kind: 'file' | 'directory' | 'symlink' | 'hardlink' | 'other'; size: number };

export function planSandboxArchive(entries: Entry[], budget: { maxFiles: number; maxBytes: number }) {
  if (![budget.maxFiles, budget.maxBytes].every((value) => Number.isSafeInteger(value) && value >= 0) ||
      entries.length > budget.maxFiles) throw new RangeError('Archive entry budget exceeded');
  const seen = new Map<string, Entry['kind']>();
  let bytes = 0;
  for (const { name, kind, size } of entries) {
    const path = name.split('/');
    if (!['file', 'directory'].includes(kind) || path.some((part) => !/^[a-z0-9_-][a-z0-9_.-]{0,79}$/i.test(part)) ||
        name.length > 240 || !Number.isSafeInteger(size) || size < 0 || (kind === 'directory' && size !== 0)) {
      throw new Error('Unsafe archive entry');
    }
    const key = name.toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate archive path');
    seen.set(key, kind);
    if (size > budget.maxBytes - bytes) throw new RangeError('Archive byte budget exceeded');
    bytes += size;
  }
  for (const name of seen.keys()) {
    for (let slash = name.indexOf('/'); slash !== -1; slash = name.indexOf('/', slash + 1)) {
      if (seen.get(name.slice(0, slash)) === 'file') throw new Error('Archive path overlaps a file');
    }
  }
  return { files: entries.filter(({ kind }) => kind === 'file').map(({ name }) => name), bytes };
}
