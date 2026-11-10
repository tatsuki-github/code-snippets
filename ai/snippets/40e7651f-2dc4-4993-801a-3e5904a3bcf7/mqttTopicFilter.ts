function checkMqttText(value: string) {
  if (typeof value !== 'string' || !value || /[\u0000\uD800-\uDFFF]/u.test(value) ||
      new TextEncoder().encode(value).length > 65_535) throw new SyntaxError('Invalid MQTT text');
}

export function matchesMqttFilter(filter: string, topic: string): boolean {
  checkMqttText(filter);
  checkMqttText(topic);
  if (/[+#]/.test(topic)) throw new SyntaxError('Invalid MQTT topic name');
  const pattern = filter.split('/');
  const levels = topic.split('/');
  for (const [index, part] of pattern.entries()) {
    if ((part.includes('+') && part !== '+') || (part.includes('#') && (part !== '#' || index !== pattern.length - 1))) {
      throw new SyntaxError('Invalid MQTT wildcard');
    }
  }
  if (topic.startsWith('$') && (pattern[0] === '#' || pattern[0] === '+')) return false;
  for (const [index, part] of pattern.entries()) {
    if (part === '#') return true;
    if (index >= levels.length || (part !== '+' && part !== levels[index])) return false;
  }
  return pattern.length === levels.length;
}
