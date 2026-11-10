import { verifySvixWebhook, type SvixHeaders } from './svixWebhook';

export async function acceptGrokHook(
  body: Uint8Array, headers: SvixHeaders, secrets: readonly string[], now: number,
  claim: (tenant: string, request: string) => Promise<boolean>,
) {
  if (body.byteLength > 1024 * 1024) throw new RangeError('Hook payload exceeds local limit');
  let verified = false;
  for (const secret of secrets) {
    if (await verifySvixWebhook(body, headers, secret, now)) {
      verified = true;
      break;
    }
  }
  if (!verified) throw new Error('Invalid hook signature');
  const frame = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  if (!frame || frame.request_id !== headers.id || typeof frame.tenant_id !== 'string' ||
      !frame.tenant_id || !['prompt', 'tool_call'].includes(frame.type) || !Array.isArray(frame.messages)) {
    throw new Error('Invalid signed hook frame');
  }
  const fresh = await claim(frame.tenant_id, frame.request_id);
  return { tenant: frame.tenant_id, request: frame.request_id, duplicate: !fresh };
}
