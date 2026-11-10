import { planChatProviderFailover } from './chatProviderFailover';

export function run(s: { cases: Parameters<typeof planChatProviderFailover>[0][] }) {
  return s.cases.map((item) => planChatProviderFailover(item, 5000, true));
}
