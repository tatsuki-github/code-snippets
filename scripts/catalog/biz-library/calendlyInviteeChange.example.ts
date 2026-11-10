import { classifyCalendlyInvitee, type CalendlyInviteeEvent } from './calendlyInviteeChange';

export function run(s: { events: CalendlyInviteeEvent[] }) {
  return s.events.map(classifyCalendlyInvitee);
}
