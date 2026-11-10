import { decideGrokPrompt } from './grokHookPromptPolicy';

export function run(s: { frame: Parameters<typeof decideGrokPrompt>[0]; marker: string; limit: number }) {
  return decideGrokPrompt(s.frame, s.marker, s.limit);
}
