import { readFastaReferenceStats } from './fastaReferenceStats';

export async function run(s: { text: string }) {
  const rows = [];
  for await (const row of readFastaReferenceStats([new TextEncoder().encode(s.text)])) rows.push(row);
  return rows;
}
