export type QboBatchItem = { bId: string; Fault?: { Error: { code?: string }[] } } & Record<string, unknown>;
export type QboBatchRequest = { id: string; responseKey: string };

export function correlateQboBatch(requests: readonly QboBatchRequest[], response: { BatchItemResponse: QboBatchItem[] }) {
  const requested = new Set(requests.map(({ id }) => id));
  if (requested.size !== requests.length || requests.some(({ id, responseKey }) =>
    typeof id !== 'string' || !id.trim() || typeof responseKey !== 'string' ||
    !/^[A-Za-z][A-Za-z0-9]*$/.test(responseKey) || responseKey === 'Fault' || responseKey === 'bId')) {
    throw new TypeError('Invalid QuickBooks batch requests');
  }
  const results = new Map<string, QboBatchItem>();
  for (const item of response.BatchItemResponse) {
    if (!requested.has(item.bId) || results.has(item.bId)) throw new TypeError('Unexpected or duplicate QuickBooks bId');
    if (item.Fault != null && (!Array.isArray(item.Fault.Error) || !item.Fault.Error.length)) {
      throw new TypeError('Invalid QuickBooks batch fault');
    }
    results.set(item.bId, item);
  }
  return requests.map(({ id, responseKey }) => {
    const item = results.get(id);
    if (!item) return { id, status: 'unknown' } as const;
    if (Object.hasOwn(item, 'Fault')) {
      if (!item.Fault) return { id, status: 'unknown' } as const;
      return { id, status: 'fault', codes: item.Fault.Error.flatMap((error) => typeof error?.code === 'string' ? [error.code] : []) } as const;
    }
    if (!Object.hasOwn(item, responseKey) || item[responseKey] == null) return { id, status: 'unknown' } as const;
    return { id, status: 'success', item } as const;
  });
}
