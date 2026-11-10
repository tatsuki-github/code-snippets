import { composeBudgetedChat } from './chatContextGroups';

export function run(s: { history: Parameters<typeof composeBudgetedChat>[0]; fixed: Parameters<typeof composeBudgetedChat>[1]; limit: number }) {
  return composeBudgetedChat(s.history, s.fixed, s.limit);
}
