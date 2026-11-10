export type WrappedPush = { subscription: string; message: { messageId: string; data?: string } };

export function readPubSubPush(push: WrappedPush, expectedSubscription: string, maxBytes = 1_048_576) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid Pub/Sub size limit');
  if (!expectedSubscription || push.subscription !== expectedSubscription) return null;
  const { messageId, data = '' } = push.message ?? {};
  if (typeof messageId !== 'string' || !messageId || typeof data !== 'string' ||
      data.length > 4 * Math.ceil(maxBytes / 3) ||
      data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) {
    throw new TypeError('Invalid Pub/Sub message');
  }
  const raw = atob(data);
  if (raw.length > maxBytes || btoa(raw) !== data) throw new RangeError('Invalid Pub/Sub data or size');
  return { messageId, bytes: Uint8Array.from(raw, (char) => char.charCodeAt(0)) };
}
