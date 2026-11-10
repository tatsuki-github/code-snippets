import { maskPii } from './piiMask';
import { signWebhookHmac } from './webhookSignature';

type Log = { tenant: string; participant: string; role: 'user' | 'assistant'; text: string };

export async function pseudonymizeChatExport(rows: readonly Log[], tenant: string, exportKey: string) {
  if (!tenant || !exportKey || rows.length > 10_000) throw new TypeError('Invalid chat export configuration');
  const out = [];
  const aliases = new Map<string, string>();
  for (const row of rows) {
    if (row.tenant !== tenant) continue;
    if (!row.participant || !['user', 'assistant'].includes(row.role) || typeof row.text !== 'string' || row.text.length > 16_000) {
      throw new TypeError('Invalid chat export row');
    }
    let participant = aliases.get(row.participant);
    if (!participant) {
      participant = await signWebhookHmac(JSON.stringify(['chat-export/v1', tenant, row.participant]), exportKey);
      aliases.set(row.participant, participant);
    }
    out.push({ participant, role: row.role, text: maskPii(row.text).text });
  }
  return out;
}
