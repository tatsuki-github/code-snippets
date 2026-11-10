type Order = { id: string; tenant: string; owner: string; status: string; deliveryDate?: string };
type Scope = { tenant: string; owner: string; requestedId: string; verified: boolean };

export function discloseOrderChatStatus(order: Order | null, scope: Scope) {
  if (!scope.tenant || !scope.owner || !/^[A-Za-z0-9_-]{1,64}$/.test(scope.requestedId)) throw new TypeError('Invalid order lookup scope');
  if (scope.verified !== true || !order || order.tenant !== scope.tenant || order.owner !== scope.owner || order.id !== scope.requestedId) {
    return { kind: 'unavailable' } as const;
  }
  if (!['processing', 'shipped', 'delivered', 'cancelled'].includes(order.status) ||
      (order.deliveryDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(order.deliveryDate))) throw new TypeError('Invalid order summary');
  return { kind: 'order', id: order.id, status: order.status, deliveryDate: order.deliveryDate ?? null } as const;
}
