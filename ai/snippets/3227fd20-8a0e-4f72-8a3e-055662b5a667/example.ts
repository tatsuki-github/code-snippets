import { discloseOrderChatStatus } from './orderChatDisclosure';

export function run(s: { order: Parameters<typeof discloseOrderChatStatus>[0]; scope: Parameters<typeof discloseOrderChatStatus>[1] }) {
  return { allowed: discloseOrderChatStatus(s.order, s.scope), other: discloseOrderChatStatus(s.order, { ...s.scope, owner: 'other' }) };
}
