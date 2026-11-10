import { matchesMqttFilter } from './mqttTopicFilter';

export function run(s: { pairs: [string, string][] }) {
  return s.pairs.map(([filter, topic]) => matchesMqttFilter(filter, topic));
}
