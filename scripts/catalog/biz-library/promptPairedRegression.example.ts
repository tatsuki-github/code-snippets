import { comparePromptRevisions } from './promptPairedRegression';

export function run(s: { old: Parameters<typeof comparePromptRevisions>[0]; next: Parameters<typeof comparePromptRevisions>[1]; critical: string[] }) {
  return comparePromptRevisions(s.old, s.next, new Set(s.critical));
}
