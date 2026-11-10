type Request = { tenant: string; calendar: string; call: string; start: number; end: number };
type Reservation = Request & { state: 'held' | 'confirmed'; expiresAt?: number };

export function planVoiceBookingHold(rows: readonly Reservation[], request: Request, now: number) {
  const valid = (row: Request) => row.tenant && row.calendar && row.call &&
    Number.isSafeInteger(row.start) && Number.isSafeInteger(row.end) && row.start < row.end;
  if (!valid(request) || !Number.isSafeInteger(now) || request.start <= now ||
      !Number.isSafeInteger(now + 180_000)) throw new TypeError('Invalid voice booking request');
  let own: Reservation | undefined;
  for (const row of rows) {
    if (row.tenant !== request.tenant || row.calendar !== request.calendar) continue;
    if (!valid(row) || !['held', 'confirmed'].includes(row.state) ||
        (row.state === 'held' && !Number.isSafeInteger(row.expiresAt))) throw new TypeError('Invalid booking reservation');
    if (row.state === 'held' && row.expiresAt! <= now) continue;
    if (row.start >= request.end || request.start >= row.end) continue;
    if (row.call === request.call && row.start === request.start && row.end === request.end) own = row;
    else return { kind: 'busy' } as const;
  }
  if (own) return { kind: 'repeat', reservation: own } as const;
  return { kind: 'hold', reservation: { ...request, state: 'held', expiresAt: Math.min(request.start, now + 180_000) } } as const;
}
