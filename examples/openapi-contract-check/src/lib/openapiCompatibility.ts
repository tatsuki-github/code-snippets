/** 既存クライアントに影響する OpenAPI 3.1 の構造変更。detail はパラメーター名または成功ステータス。 */
export type OpenApiChange = {
  operation: string;
  code: 'operation-removed' | 'parameter-removed' | 'parameter-now-required' | 'body-now-required' | 'success-status-removed';
  detail?: string;
};

type JsonObject = Record<string, unknown>;
type Operation = { parameters: Map<string, boolean>; bodyRequired: boolean; success: Set<string> };
const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const LOCATIONS = new Set(['query', 'path', 'header', 'cookie']);
const RESERVED_HEADERS = new Set(['accept', 'content-type', 'authorization']);

function object(value: unknown, where: string): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError(`${where} にオブジェクトが必要です`);
  }
  return value as JsonObject;
}

function inline(value: unknown, where: string): JsonObject {
  const result = object(value, where);
  if (Object.hasOwn(result, '$ref')) throw new TypeError(`${where} の $ref を比較前に展開してください`);
  return result;
}

function isRequired(value: unknown, where: string): boolean {
  if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`${where}.required は真偽値にしてください`);
  return value === true;
}

function parameters(value: unknown, where: string): Map<string, boolean> {
  const result = new Map<string, boolean>();
  if (value === undefined) return result;
  if (!Array.isArray(value)) throw new TypeError(`${where}.parameters に配列が必要です`);
  for (const [i, item] of value.entries()) {
    const path = `${where}.parameters[${i}]`;
    const { name, in: location, required } = inline(item, path);
    if (typeof name !== 'string' || !name || typeof location !== 'string' || !LOCATIONS.has(location)) {
      throw new TypeError(`${path} の name または in が不正です`);
    }
    const canonicalName = location === 'header' ? name.toLowerCase() : name;
    if (location === 'header' && RESERVED_HEADERS.has(canonicalName)) continue;
    const key = `${location} ${canonicalName}`;
    if (result.has(key)) throw new TypeError(`${path} の ${key} が重複しています`);
    const mustSend = isRequired(required, path);
    if (location === 'path' && !mustSend) throw new TypeError(`${path} のパスパラメーターは必須です`);
    result.set(key, mustSend);
  }
  return result;
}

function readOperations(document: unknown, label: string): Map<string, Operation> {
  const root = object(document, label);
  if (typeof root.openapi !== 'string' || !/^3\.1\.\d+$/.test(root.openapi)) {
    throw new TypeError(`${label} は OpenAPI 3.1 の JSON にしてください`);
  }
  const paths = root.paths === undefined ? {} : object(root.paths, `${label}.paths`);
  const result = new Map<string, Operation>();
  for (const path of Object.keys(paths).filter((key) => key.startsWith('/')).sort()) {
    const where = `${label}.paths[${path}]`;
    const item = inline(paths[path], where);
    const inherited = parameters(item.parameters, where);
    for (const method of METHODS) {
      if (!Object.hasOwn(item, method)) continue;
      const operation = `${method.toUpperCase()} ${path}`;
      const location = `${label} ${operation}`;
      const spec = object(item[method], location);
      const own = parameters(spec.parameters, location);
      const body = spec.requestBody === undefined ? {} : inline(spec.requestBody, `${location}.requestBody`);
      const responses = spec.responses === undefined ? {} : object(spec.responses, `${location}.responses`);
      result.set(operation, {
        parameters: new Map([...inherited, ...own]),
        bodyRequired: isRequired(body.required, `${location}.requestBody`),
        success: new Set(Object.keys(responses).filter((key) => /^2(?:\d\d|XX)$/.test(key))),
      });
    }
  }
  return result;
}

/** パス・メソッド、実効パラメーター、必須ボディ、明示された 2xx ステータスを比較する。スキーマは比較しない。 */
export function diffOpenApiCompatibility(before: unknown, after: unknown): OpenApiChange[] {
  const previous = readOperations(before, 'before');
  const current = readOperations(after, 'after');
  const changes: OpenApiChange[] = [];
  for (const [operation, oldSpec] of previous) {
    const newSpec = current.get(operation);
    if (!newSpec) {
      changes.push({ operation, code: 'operation-removed' });
      continue;
    }
    for (const key of oldSpec.parameters.keys()) {
      if (!newSpec.parameters.has(key)) changes.push({ operation, code: 'parameter-removed', detail: key });
    }
    for (const [key, required] of newSpec.parameters) {
      if (required && !oldSpec.parameters.get(key)) {
        changes.push({ operation, code: 'parameter-now-required', detail: key });
      }
    }
    if (newSpec.bodyRequired && !oldSpec.bodyRequired) changes.push({ operation, code: 'body-now-required' });
    for (const status of oldSpec.success) {
      if (!newSpec.success.has(status) && !newSpec.success.has('2XX')) {
        changes.push({ operation, code: 'success-status-removed', detail: status });
      }
    }
  }
  return changes;
}
