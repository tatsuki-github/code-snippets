import { verifyLineSignature } from './webhookSignature';

export type LineInboxEvent = Record<string, unknown> & { webhookEventId: string; type: string; timestamp: number };
export type LineInboxStore = {
  /** 1 トランザクションで保存し、(destination, webhookEventId) を一意制約にする。戻り値は新規保存件数。 */
  putMany(destination: string, events: readonly LineInboxEvent[]): Promise<number>;
};

/** LINE の受信バイト列を検証し、再送を含むイベントを Inbox に渡す。空イベントも有効。 */
export async function ingestLineWebhook(rawBody: Uint8Array, signature: string | null, o: {
  channelSecret: string; destination: string; store: LineInboxStore;
}): Promise<{ accepted: number; duplicate: number }> {
  if (!await verifyLineSignature(rawBody, signature, o.channelSecret)) throw new Error('invalid LINE signature');
  const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  if (!o.destination || body?.destination !== o.destination || !Array.isArray(body.events)) {
    throw new TypeError('invalid LINE destination or events');
  }
  const events: LineInboxEvent[] = body.events.map((event: LineInboxEvent) => {
    if (typeof event?.webhookEventId !== 'string' || !event.webhookEventId || typeof event.type !== 'string'
      || !event.type || !Number.isSafeInteger(event.timestamp) || event.timestamp < 0) {
      throw new TypeError('invalid LINE event');
    }
    return event;
  });
  if (events.length === 0) return { accepted: 0, duplicate: 0 };
  const accepted = await o.store.putMany(o.destination, events);
  if (!Number.isSafeInteger(accepted) || accepted < 0 || accepted > events.length) throw new Error('invalid LINE inbox count');
  return { accepted, duplicate: events.length - accepted };
}
