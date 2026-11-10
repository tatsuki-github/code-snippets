import { routeSlackAiThread } from './slackAiThreadRoute';

export function run(s: { events: Parameters<typeof routeSlackAiThread>[1][] }) {
  const config = { team: 'T1', botUser: 'BOT', channels: new Set(['C1']), threads: new Set(['["T1","C1","100.000001"]']) };
  return s.events.map((event) => routeSlackAiThread('T1', event, config));
}
