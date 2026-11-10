export type CalendlyInviteeEvent = {
  event: string; payload: { uri: string; rescheduled?: boolean; old_invitee?: string | null; new_invitee?: string | null };
};

function inviteeUri(value: string) {
  if (typeof value !== 'string' || !/^https:\/\/api\.calendly\.com\/scheduled_events\/[A-Za-z0-9-]+\/invitees\/[A-Za-z0-9-]+$/.test(value)) {
    throw new TypeError('Invalid Calendly invitee URI');
  }
  return value;
}

export function classifyCalendlyInvitee(event: CalendlyInviteeEvent) {
  if (event.event !== 'invitee.created' && event.event !== 'invitee.canceled') return null;
  const payload = event.payload;
  const uri = inviteeUri(payload.uri);
  if (event.event === 'invitee.created') {
    const previous = payload.old_invitee == null ? null : inviteeUri(payload.old_invitee);
    if (previous === uri) throw new TypeError('Calendly invitee cannot supersede itself');
    return { kind: 'created', uri, previous } as const;
  }
  const next = payload.new_invitee == null ? null : inviteeUri(payload.new_invitee);
  if (next === uri) throw new TypeError('Calendly invitee cannot replace itself');
  return { kind: 'canceled', uri, rescheduled: payload.rescheduled === true, next } as const;
}
