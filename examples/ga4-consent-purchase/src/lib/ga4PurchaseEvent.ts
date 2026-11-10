export type Purchase = {
  analyticsAllowed: boolean; clientId: string; transactionId: string; currency: string; fractionDigits: number;
  items: { id: string; quantity: number; unitMinor: number }[];
};

export function buildGa4Purchase(order: Purchase) {
  if (order.analyticsAllowed !== true) return null;
  const id = /^[A-Za-z0-9_.-]{1,100}$/;
  if (typeof order.clientId !== 'string' || !id.test(order.clientId) ||
      typeof order.transactionId !== 'string' || !id.test(order.transactionId) ||
      typeof order.currency !== 'string' || !/^[A-Z]{3}$/.test(order.currency) ||
      !Number.isInteger(order.fractionDigits) || order.fractionDigits < 0 || order.fractionDigits > 3 ||
      order.items.length < 1 || order.items.length > 200) throw new TypeError('Invalid GA4 purchase metadata');
  const factor = 10 ** order.fractionDigits;
  let total = 0;
  const items = order.items.map(({ id: itemId, quantity, unitMinor }) => {
    if (typeof itemId !== 'string' || !id.test(itemId) || !Number.isSafeInteger(quantity) || quantity < 1 ||
        !Number.isSafeInteger(unitMinor) || unitMinor < 0) throw new TypeError('Invalid GA4 item');
    total += quantity * unitMinor;
    if (!Number.isSafeInteger(total)) throw new RangeError('GA4 purchase value exceeds safe integer range');
    return { item_id: itemId, quantity, price: unitMinor / factor };
  });
  return {
    client_id: order.clientId,
    events: [{ name: 'purchase', params: {
      transaction_id: order.transactionId, currency: order.currency, value: total / factor, items,
    } }],
  };
}
