export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
type JsonObject = { [key: string]: JsonValue };
const isObject = (value: JsonValue | undefined): value is JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function applyJsonMergePatch(target: JsonValue, patch: JsonValue, maxDepth = 100): JsonValue {
  if (!Number.isSafeInteger(maxDepth) || maxDepth < 0 || maxDepth > 500) throw new RangeError('Invalid merge patch depth');
  function apply(current: JsonValue | undefined, change: JsonValue, depth: number): JsonValue {
    if (depth > maxDepth) throw new RangeError('Merge patch is too deeply nested');
    if (!isObject(change)) return change;
    const result: JsonObject = isObject(current) ? { ...current } : {};
    for (const [key, value] of Object.entries(change)) {
      if (value === null) delete result[key];
      else {
        const previous = Object.hasOwn(result, key) ? result[key] : undefined;
        Object.defineProperty(result, key, {
          value: apply(previous, value, depth + 1), enumerable: true, writable: true, configurable: true,
        });
      }
    }
    return result;
  }
  return apply(target, patch, 0);
}
