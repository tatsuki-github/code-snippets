import { hashOf } from './canonicalJson';

type Bundle = { name: string; revision: string; instructions: string; model: string; tools: Record<string, unknown> };

export function lockLlmPromptRevision(bundle: Bundle, revisions: ReadonlyMap<string, string>) {
  if (![bundle.name, bundle.revision, bundle.model].every((part) => typeof part === 'string' && part.length > 0 && part.length <= 120) ||
      typeof bundle.instructions !== 'string' || !bundle.instructions.trim() || bundle.instructions.length > 40_000 ||
      !bundle.tools || typeof bundle.tools !== 'object' || Array.isArray(bundle.tools)) throw new TypeError('Invalid prompt bundle');
  const key = JSON.stringify([bundle.name, bundle.revision]);
  const digest = hashOf({ instructions: bundle.instructions, model: bundle.model, tools: bundle.tools });
  const prior = revisions.get(key);
  if (prior !== undefined && prior !== digest) throw new TypeError('Prompt revision conflicts with published content');
  return { key, digest, reused: prior !== undefined };
}
