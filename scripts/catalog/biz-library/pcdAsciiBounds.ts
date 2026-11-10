import { readUtf8Lines } from './ndjsonStream';

export async function measurePcdAscii(chunks: Iterable<Uint8Array> | AsyncIterable<Uint8Array>) {
  const header = new Map<string, string[]>();
  const keys = new Set(['VERSION', 'FIELDS', 'SIZE', 'TYPE', 'COUNT', 'WIDTH', 'HEIGHT', 'VIEWPOINT', 'POINTS', 'DATA']);
  let fields: string[] | undefined;
  let expected = 0;
  let points = 0;
  let missing = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const count = (key: string) => {
    const values = header.get(key);
    const n = Number(values?.[0]);
    if (values?.length !== 1 || !/^\d+$/.test(values[0]) || !Number.isSafeInteger(n)) throw new SyntaxError('Invalid PCD ' + key);
    return n;
  };
  let axes: number[] = [];
  for await (const { text } of readUtf8Lines(chunks)) {
    const value = text.trim();
    if (!value || value.startsWith('#')) continue;
    const columns = value.split(/\s+/);
    if (!fields) {
      const [key, ...values] = columns;
      if (!keys.has(key) || header.has(key)) throw new SyntaxError('Unexpected or duplicate PCD header key');
      header.set(key, values);
      if (key !== 'DATA') continue;
      const names = header.get('FIELDS');
      const counts = header.get('COUNT');
      const sizes = header.get('SIZE'), types = header.get('TYPE');
      if (values.join(' ') !== 'ascii' || !['.7', '0.7'].includes(header.get('VERSION')?.join(' ') ?? '') ||
          !names || !names.length || new Set(names).size !== names.length || sizes?.length !== names.length ||
          types?.length !== names.length || sizes.some((size) => !/^[1248]$/.test(size)) || types.some((type) => !/^[FIU]$/.test(type)) ||
          (counts && (counts.length !== names.length || counts.some((n) => n !== '1')))) throw new SyntaxError('Unsupported PCD layout');
      fields = names;
      axes = ['x', 'y', 'z'].map((name) => names.indexOf(name));
      if (axes.includes(-1)) throw new SyntaxError('Missing PCD coordinate fields');
      expected = count('POINTS');
      if (count('WIDTH') * count('HEIGHT') !== expected) throw new SyntaxError('Invalid PCD dimensions');
      continue;
    }
    if (++points > expected || columns.length !== fields.length) throw new SyntaxError('Invalid PCD point count or width');
    const xyz = axes.map((axis) => columns[axis]);
    if (xyz.some((x) => !/^(?:nan|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)$/i.test(x))) throw new SyntaxError('Invalid PCD coordinate');
    const numbers = xyz.map(Number);
    if (numbers.some((n) => !Number.isFinite(n) && !Number.isNaN(n))) throw new SyntaxError('Invalid PCD coordinate');
    if (numbers.some(Number.isNaN)) { missing++; continue; }
    numbers.forEach((n, i) => { min[i] = Math.min(min[i], n); max[i] = Math.max(max[i], n); });
  }
  if (!fields || points !== expected) throw new SyntaxError('Incomplete PCD point data');
  return { points, missing, bounds: points > missing ? { min, max } : null };
}
