type Candidate = { session: string; turn: number; phone: string; issuedAt: number };
type Confirmation = { session: string; turn: number; phone: string; now: number };

export function confirmVoiceContact(candidate: Candidate, reply: Confirmation) {
  const normalize = (raw: string) => {
    if (typeof raw !== 'string' || !/^[0-9０-９ -]{7,28}$/.test(raw)) throw new TypeError('Invalid callback number');
    const value = raw.normalize('NFKC').replace(/[ -]/g, '');
    if (!/^\d{7,15}$/.test(value)) throw new TypeError('Invalid callback number');
    return value;
  };
  if (!candidate.session || !Number.isSafeInteger(candidate.turn) || candidate.turn < 1 ||
      ![candidate.issuedAt, reply.now].every((n) => Number.isSafeInteger(n) && n >= 0)) throw new TypeError('Invalid callback confirmation');
  if (candidate.session !== reply.session || candidate.turn !== reply.turn ||
      reply.now < candidate.issuedAt || reply.now - candidate.issuedAt >= 120_000) return { kind: 'stale' } as const;
  const number = normalize(candidate.phone);
  return normalize(reply.phone) === number ? { kind: 'confirmed', last4: number.slice(-4) } as const : { kind: 'mismatch' } as const;
}
