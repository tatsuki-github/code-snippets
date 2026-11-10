export function routeCloudEvent(input: unknown, allowed: ReadonlyMap<string, ReadonlySet<string>>) {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new TypeError('Expected a CloudEvents object');
  const event = input as Record<string, unknown>;
  const { specversion, id, source, type } = event;
  if (specversion !== '1.0' || typeof id !== 'string' || !id.trim() ||
      typeof source !== 'string' || !source.trim() || typeof type !== 'string' || !type.trim()) {
    throw new TypeError('Invalid CloudEvents context');
  }
  if (!allowed.get(source)?.has(type)) return null;
  const hasData = Object.hasOwn(event, 'data');
  const hasBinary = Object.hasOwn(event, 'data_base64');
  if (hasData && hasBinary) throw new TypeError('CloudEvents data fields are mutually exclusive');
  if (hasBinary && (typeof event.data_base64 !== 'string' || event.data_base64.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(event.data_base64))) throw new TypeError('Invalid CloudEvents binary data');
  return { id, source, type, dedupeKey: JSON.stringify([source, id]), ...(hasBinary ? { dataBase64: event.data_base64 } : { data: event.data }) };
}
