import { planUniqueChatTickets } from './chatTicketDedupe';

export function run(s: { items: Parameters<typeof planUniqueChatTickets>[0]; existing: string[] }) {
  return planUniqueChatTickets(s.items, new Set(s.existing));
}
