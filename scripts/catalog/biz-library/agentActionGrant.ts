import { hashOf } from './canonicalJson';
import { signWebhookHmac, verifyHmacSha256 } from './webhookSignature';

type Action = { tenant: string; actor: string; grantId: string; tool: string; args: unknown; expiresAt: number };

function message(action: Action) {
  const { tenant, actor, grantId, tool, args, expiresAt } = action;
  if (![tenant, actor, grantId, tool].every((part) => typeof part === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(part)) ||
      !Number.isSafeInteger(expiresAt) || expiresAt < 1) throw new TypeError('Invalid agent grant identity');
  return JSON.stringify(['agent-action/v1', tenant, actor, grantId, tool, hashOf(args), expiresAt]);
}

export async function signAgentAction(action: Action, key: string, now: number) {
  if (!Number.isSafeInteger(now) || now < 0 || action.expiresAt <= now || action.expiresAt - now > 900_000) {
    throw new RangeError('Invalid agent grant lifetime');
  }
  return signWebhookHmac(message(action), key);
}

export async function verifyAgentAction(action: Action, signature: string, key: string, now: number) {
  if (!Number.isSafeInteger(now) || now < 0 || action.expiresAt <= now || action.expiresAt - now > 900_000) return false;
  return verifyHmacSha256(message(action), key, signature);
}
