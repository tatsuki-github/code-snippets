import { gateChatCanary } from './chatCanarySlo';

export function run(s: { rows: Parameters<typeof gateChatCanary>[0]; policy: Parameters<typeof gateChatCanary>[1] }) {
  return gateChatCanary(s.rows, s.policy);
}
