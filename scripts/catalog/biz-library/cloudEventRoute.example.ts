import { routeCloudEvent } from './cloudEventRoute';

export function run(s: { events: unknown[] }) {
  const allowed = new Map([
    ['/warehouse', new Set(['item.checked'])],
    ['/dispatch', new Set(['item.checked'])],
  ]);
  return s.events.map((event) => routeCloudEvent(event, allowed));
}
