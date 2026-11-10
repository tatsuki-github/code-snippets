import { acceptGrokHook } from './grokHookSignedIntake';

export async function run(s: { frame: { request_id: string; tenant_id: string; type: string; source: { application: string }; messages: unknown[] }; duplicate: boolean; tampered: boolean }) {
  const id = s.frame.request_id;
  const timestamp = '1800000000';
  const raw = JSON.stringify(s.frame);
  const key = new TextEncoder().encode('fixture-signing-key');
  const secret = 'whsec_' + btoa(String.fromCharCode(...key));
  const signingKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', signingKey, new TextEncoder().encode(id + '.' + timestamp + '.' + raw));
  const signature = 'v1,' + btoa(String.fromCharCode(...new Uint8Array(mac)));
  return acceptGrokHook(new TextEncoder().encode(raw + (s.tampered ? ' ' : '')), { id, timestamp, signature },
    [secret], Number(timestamp) * 1000, async () => !s.duplicate);
}
