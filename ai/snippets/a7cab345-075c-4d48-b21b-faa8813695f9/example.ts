import { lockLlmPromptRevision } from './llmPromptRevisionLock';

export function run(s: { bundle: Parameters<typeof lockLlmPromptRevision>[0]; published: [string, string][] }) {
  const known = new Map(s.published);
  const first = lockLlmPromptRevision(s.bundle, known);
  const retry = lockLlmPromptRevision(s.bundle, new Map([[first.key, first.digest]]));
  return { key: first.key, first: first.reused, retry: retry.reused };
}
