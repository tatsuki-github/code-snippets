type Event = { type: string; channel: string; user?: string; ts: string; thread_ts?: string; bot_id?: string; subtype?: string };

export function routeSlackAiThread(
  team: string, event: Event, config: { team: string; botUser: string; channels: ReadonlySet<string>; threads: ReadonlySet<string> },
) {
  if (team !== config.team || !config.channels.has(event.channel) || !event.user || event.user === config.botUser ||
      event.bot_id || event.subtype || (event.type !== 'app_mention' && event.type !== 'message')) return null;
  const thread = event.thread_ts ?? event.ts;
  if (typeof thread !== 'string' || typeof event.ts !== 'string' ||
      !/^\d{1,16}\.\d{6}$/.test(thread) || !/^\d{1,16}\.\d{6}$/.test(event.ts)) throw new TypeError('Invalid Slack message timestamp');
  const key = JSON.stringify([team, event.channel, thread]);
  if (event.type === 'message' && (!event.thread_ts || !config.threads.has(key))) return null;
  return { key, channel: event.channel, threadTs: thread, fromTs: event.ts };
}
