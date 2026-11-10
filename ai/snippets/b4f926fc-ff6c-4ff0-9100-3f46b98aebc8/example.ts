import { measurePcdAscii } from './pcdAsciiBounds';

export function run(s: { text: string }) {
  return measurePcdAscii([new TextEncoder().encode(s.text)]);
}
