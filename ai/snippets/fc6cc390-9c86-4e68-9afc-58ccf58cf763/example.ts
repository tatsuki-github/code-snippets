import { collectEpcisShipping } from './epcisShippingEvents';

export function run(s: { events: Parameters<typeof collectEpcisShipping>[0] }) {
  return collectEpcisShipping(s.events);
}
