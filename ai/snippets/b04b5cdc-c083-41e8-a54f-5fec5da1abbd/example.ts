import { transitionAgentEffect } from './agentEffectLedger';

export function run(s: { commands: Parameters<typeof transitionAgentEffect>[1][] }) {
  let state: Parameters<typeof transitionAgentEffect>[0] = null;
  return s.commands.map((command) => {
    const result: ReturnType<typeof transitionAgentEffect> = transitionAgentEffect(state, command);
    state = result.state;
    return result.decision;
  });
}
