import { readNdjson } from './ndjsonStream';

export async function run(s: { text: string; maxLineBytes: number }) {
  const bytes = new TextEncoder().encode(s.text);
  const values: unknown[] = [];
  for await (const value of readNdjson(Array.from(bytes, (byte) => Uint8Array.of(byte)), s.maxLineBytes)) {
    values.push(value);
  }
  return values;
}
