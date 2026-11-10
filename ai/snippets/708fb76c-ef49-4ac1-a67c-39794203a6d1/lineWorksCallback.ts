import { verifyHmacSha256 } from './webhookSignature';

export type WorksTextMessage = { domainId: number; userId: string; channelId?: string; issuedTime: string; text: string };

/** LINE WORKS の Bot Secret で検証し、設定済みの Bot とドメインからのテキストだけ取り出す。 */
export async function readWorksTextMessage(rawBody: Uint8Array, headers: Headers, o: {
  botId: string; botSecret: string; domainId: number;
}): Promise<WorksTextMessage | null> {
  if (!o.botId || headers.get('x-works-botid') !== o.botId
    || !await verifyHmacSha256(rawBody, o.botSecret, headers.get('x-works-signature'), 'base64')) {
    throw new Error('invalid LINE WORKS bot or signature');
  }
  const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  if (typeof body?.type !== 'string' || body.source?.domainId !== o.domainId || !Number.isSafeInteger(o.domainId) || o.domainId <= 0) {
    throw new TypeError('invalid LINE WORKS domain or event');
  }
  if (body.type !== 'message' || body.content?.type !== 'text') return null;
  const { userId, channelId } = body.source;
  if (typeof userId !== 'string' || !userId || (channelId !== undefined && (typeof channelId !== 'string' || !channelId))
    || typeof body.content.text !== 'string' || typeof body.issuedTime !== 'string' || !Number.isFinite(Date.parse(body.issuedTime))) {
    throw new TypeError('invalid LINE WORKS text message');
  }
  return { domainId: o.domainId, userId, channelId, issuedTime: body.issuedTime, text: body.content.text };
}
