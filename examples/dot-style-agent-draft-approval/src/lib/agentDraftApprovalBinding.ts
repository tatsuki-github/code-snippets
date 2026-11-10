type Draft = { id: string; owner: string; account: string; to: string[]; subject: string; body: string };

export async function fingerprintAgentDraft(draft: Draft) {
  if (!draft.id || !draft.owner || !draft.account || !draft.to.length ||
      draft.to.some((recipient) => !/^[^@\s,]+@[^@\s,]+$/.test(recipient)) || /[\r\n]/.test(draft.subject)) {
    throw new Error('Invalid draft envelope');
  }
  const data = [draft.id, draft.owner, draft.account, draft.to, draft.subject, draft.body];
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function planApprovedDraft(
  draft: Draft, approval: { owner: string; fingerprint: string; expiresAt: number }, now: number,
) {
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(approval.expiresAt) ||
      now >= approval.expiresAt || draft.owner !== approval.owner ||
      await fingerprintAgentDraft(draft) !== approval.fingerprint) throw new Error('Draft approval mismatch');
  return { draftId: draft.id, deliveryId: approval.fingerprint, recipients: draft.to.length };
}
