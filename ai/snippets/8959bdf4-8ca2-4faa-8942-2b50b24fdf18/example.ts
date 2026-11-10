import { simulateGrokHookMode } from './grokHookRolloutMode';

export function run(s: { scenarios: Parameters<typeof simulateGrokHookMode>[] }) {
  return s.scenarios.map(([mode, result]) => simulateGrokHookMode(mode, result));
}
