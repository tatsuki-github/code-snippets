import { createPublicKey, verify } from 'node:crypto';

export type DiscordInteraction = { kind: 'ping'; response: { type: 1 } }
  | { kind: 'command'; id: string; name: string; userId: string; guildId?: string };
const SNOWFLAKE = /^\d{1,20}$/;

/** Ed25519 で timestamp と生ボディを検証する。PING とチャット入力コマンドを受け付ける。 */
export async function readDiscordInteraction(rawBody: Uint8Array, headers: Headers, o: {
  publicKeyHex: string; applicationId: string; now?: number;
}): Promise<DiscordInteraction> {
  if (!/^[a-f\d]{64}$/i.test(o.publicKeyHex)) throw new TypeError('invalid Discord public key');
  const timestamp = headers.get('x-signature-timestamp') ?? '';
  const signature = headers.get('x-signature-ed25519') ?? '';
  const age = (o.now ?? Date.now()) / 1000 - Number(timestamp);
  if (!/^\d+$/.test(timestamp) || !Number.isFinite(age) || Math.abs(age) > 300 || !/^[a-f\d]{128}$/i.test(signature)) {
    throw new Error('invalid Discord signature or timestamp');
  }
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(o.publicKeyHex, 'hex')]);
  const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
  if (!verify(null, Buffer.concat([Buffer.from(timestamp), rawBody]), key, Buffer.from(signature, 'hex'))) {
    throw new Error('invalid Discord signature');
  }
  const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  if (!SNOWFLAKE.test(o.applicationId)) throw new TypeError('invalid Discord application configuration');
  if (body?.type === 1 && (body.application_id === undefined || body.application_id === o.applicationId)) {
    return { kind: 'ping', response: { type: 1 } };
  }
  if (body?.application_id !== o.applicationId) throw new Error('unexpected Discord application');
  const userId = body.member?.user?.id ?? body.user?.id;
  const guildId = body.guild_id;
  if (body.type !== 2 || body.data?.type !== 1 || typeof body.data.name !== 'string' || !body.data.name
    || typeof body.id !== 'string' || !SNOWFLAKE.test(body.id) || typeof userId !== 'string' || !SNOWFLAKE.test(userId)
    || (guildId !== undefined && (typeof guildId !== 'string' || !SNOWFLAKE.test(guildId)))) {
    throw new TypeError('unsupported or invalid Discord interaction');
  }
  return { kind: 'command', id: body.id, name: body.data.name, userId, guildId };
}
