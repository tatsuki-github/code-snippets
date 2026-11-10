import { verifyHmacSha256, type WebhookBody } from './webhookSignature';

export async function selectDropboxChanges(body: WebhookBody, signature: string | null, secret: string, connected: ReadonlySet<string>) {
  if (!await verifyHmacSha256(body, secret, signature)) return null;
  const text = typeof body === 'string' ? body : new TextDecoder('utf-8', { fatal: true }).decode(body);
  const payload = JSON.parse(text) as { list_folder?: { accounts?: unknown } };
  const accounts = payload?.list_folder?.accounts;
  if (!Array.isArray(accounts) || accounts.some((id) => typeof id !== 'string' || !id)) {
    throw new TypeError('Invalid Dropbox accounts');
  }
  return [...new Set<string>(accounts)].filter((id) => connected.has(id));
}
