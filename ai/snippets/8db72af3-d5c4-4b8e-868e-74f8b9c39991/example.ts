import { summarizeFastqReads } from './fastqReadQc';

export function run(s: { text: string }) {
  return summarizeFastqReads([new TextEncoder().encode(s.text)]);
}
