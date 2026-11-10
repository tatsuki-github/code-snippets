import { resolveJsonPointer } from './jsonPointer';

export function run(s: { data: unknown; fields: Record<string, string> }) {
  return Object.fromEntries(Object.entries(s.fields).map(([name, pointer]) => [name, resolveJsonPointer(s.data, pointer)]));
}
