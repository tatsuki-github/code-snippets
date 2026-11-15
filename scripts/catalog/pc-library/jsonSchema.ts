// JSON Schema（draft 2020-12 の主要なキーワード）の検証。外部ライブラリなし。$ref は文書内のみ。

export type JsonValue = null | boolean | number | string | JsonValue[] | { [k: string]: JsonValue };
export type Schema = boolean | { [keyword: string]: any };
export interface ValidationIssue {
  /** 値の場所（JSON Pointer。例: /items/0/name）。 */
  path: string;
  /** 違反したキーワード。 */
  keyword: string;
  message: string;
  /** スキーマ側の場所。 */
  schemaPath: string;
}
export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
}
export interface SchemaOptions {
  /** format を検証する（既定 false。2020-12 では format は注釈で、検証は任意）。対応: date・date-time・time・email・uuid・ipv4・ipv6・uri・hostname。 */
  formats?: boolean;
  /** 見つかったエラーの上限（既定 100）。超えたら打ち切る。 */
  maxErrors?: number;
  /** $ref をたどる深さの上限（既定 64）。循環した参照で止まらなくなるのを防ぐ。 */
  maxDepth?: number;
  /** pattern の長さの上限（既定 1000）。信頼できないスキーマの正規表現による暴走（ReDoS）の対策の一部。 */
  maxPatternLength?: number;
}
export class SchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaError';
  }
}

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const typeOf = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v);
const matchesType = (v: unknown, t: string): boolean => (t === 'number' ? typeof v === 'number' : t === 'integer' ? typeof v === 'number' && Number.isInteger(v) : typeOf(v) === t);
/** JSON としての等価（1 と 1.0 は同じ、true と 1 は別、キーの順序は無関係）。 */
export const deepEqual = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a as object);
  return ka.length === Object.keys(b as object).length && ka.every((k) => own(b as object, k) && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};
const ptr = (path: (string | number)[]): string => path.map((p) => '/' + String(p).replace(/~/g, '~0').replace(/\//g, '~1')).join('');
const codePoints = (s: string): number => {
  let n = 0;
  for (const _ of s) n++;
  return n;
};

const FORMATS: Record<string, (s: string) => boolean> = {
  date: (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
    return d.getUTCFullYear() === +m[1]! && d.getUTCMonth() === +m[2]! - 1 && d.getUTCDate() === +m[3]!;
  },
  time: (s) => /^([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?(Z|z|[+-]([01]\d|2[0-3]):[0-5]\d)$/.test(s),
  'date-time': (s) => {
    const [d, t, ...rest] = s.split(/[Tt]/);
    return rest.length === 0 && d !== undefined && t !== undefined && FORMATS.date!(d) && FORMATS.time!(t);
  },
  email: (s) => /^[^\s@"(),:;<>[\\\]]+@[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/.test(s) && s.length <= 254,
  uuid: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s),
  ipv4: (s) => /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/.test(s),
  ipv6: (s) => {
    if (!/^[0-9A-Fa-f:.]+$/.test(s) || /:::/.test(s) || (s.match(/::/g) ?? []).length > 1) return false;
    let t = s;
    if (t.includes('.')) {
      const i = t.lastIndexOf(':');
      if (!FORMATS.ipv4!(t.slice(i + 1))) return false;
      t = t.slice(0, i + 1) + '0:0';
    }
    const groups = t.split(':');
    if (t.includes('::')) return groups.length <= 8 && groups.every((g) => g === '' || /^[0-9A-Fa-f]{1,4}$/.test(g)) && !(t.startsWith(':') && !t.startsWith('::')) && !(t.endsWith(':') && !t.endsWith('::'));
    return groups.length === 8 && groups.every((g) => /^[0-9A-Fa-f]{1,4}$/.test(g));
  },
  uri: (s) => /^[A-Za-z][A-Za-z0-9+.-]*:[^\s]*$/.test(s),
  hostname: (s) => s.length <= 253 && /^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/.test(s),
};

/** スキーマを検査して、検証関数を返す。スキーマの誤り（型・$ref の行き先・正規表現）は SchemaError。 */
export const compileSchema = (root: Schema, options: SchemaOptions = {}): ((instance: unknown) => ValidationResult) => {
  const maxErrors = options.maxErrors ?? 100;
  const maxDepth = options.maxDepth ?? 64;
  const maxPattern = options.maxPatternLength ?? 1000;
  const regexCache = new Map<string, RegExp>();
  const re = (p: string): RegExp => {
    let r = regexCache.get(p);
    if (!r) {
      if (p.length > maxPattern) throw new SchemaError(`pattern が長すぎます（${p.length} > ${maxPattern}）`);
      try {
        r = new RegExp(p, 'u');
      } catch (e) {
        throw new SchemaError(`pattern が正規表現として正しくありません: ${p}（${(e as Error).message}）`);
      }
      regexCache.set(p, r);
    }
    return r;
  };
  const resolveRef = (ref: string): Schema => {
    if (!ref.startsWith('#')) throw new SchemaError(`外部の $ref は使えません: ${ref}`);
    let cur: unknown = root;
    if (ref === '#') return root;
    if (!ref.startsWith('#/')) {
      // $anchor / $id による参照（#name）
      const found = findAnchor(root, ref.slice(1));
      if (found === undefined) throw new SchemaError(`$ref の行き先が見つかりません: ${ref}`);
      return found;
    }
    for (const raw of ref.slice(2).split('/')) {
      const k = decodeURIComponent(raw).replace(/~1/g, '/').replace(/~0/g, '~');
      if (Array.isArray(cur) && /^\d+$/.test(k)) cur = cur[Number(k)];
      else if (isObj(cur) && own(cur, k)) cur = cur[k];
      else throw new SchemaError(`$ref の行き先が見つかりません: ${ref}`);
    }
    if (typeof cur !== 'boolean' && !isObj(cur)) throw new SchemaError(`$ref の行き先がスキーマではありません: ${ref}`);
    return cur as Schema;
  };
  const findAnchor = (s: unknown, name: string, depth = 0): Schema | undefined => {
    if (depth > 100 || !isObj(s)) return undefined;
    if (s.$anchor === name) return s as Schema;
    for (const v of Object.values(s)) {
      for (const c of Array.isArray(v) ? v : [v]) {
        const f = findAnchor(c, name, depth + 1);
        if (f) return f;
      }
      if (isObj(v)) for (const c of Object.values(v)) { const f = findAnchor(c, name, depth + 1); if (f) return f; }
    }
    return undefined;
  };

  /** スキーマ s に対して値 v を検証し、違反を errors に足す（unevaluated* は未対応）。 */
  const check = (s: Schema, v: unknown, path: (string | number)[], sp: string, errors: ValidationIssue[], depth: number): void => {
    if (errors.length >= maxErrors) return;
    if (depth > maxDepth) throw new SchemaError('$ref が深すぎます（循環している可能性があります）');
    if (s === true) return;
    const fail = (keyword: string, message: string) => {
      if (errors.length < maxErrors) errors.push({ path: ptr(path), keyword, message, schemaPath: `${sp}/${keyword}` });
    };
    if (s === false) {
      errors.push({ path: ptr(path), keyword: 'false', message: 'この値は許されていません（スキーマが false）', schemaPath: sp });
      return;
    }
    if (!isObj(s)) throw new SchemaError(`スキーマはオブジェクトか真偽値です（${sp || '#'}）`);
    const sub = (child: Schema, key: string | number, extra: (string | number)[] = []): ValidationIssue[] => {
      const e: ValidationIssue[] = [];
      check(child, v, path.concat(extra), `${sp}/${key}`, e, depth + 1);
      return e;
    };
    if (typeof s.$ref === 'string') check(resolveRef(s.$ref), v, path, `${sp}/$ref`, errors, depth + 1);
    if (own(s, 'const') && !deepEqual(v, s.const)) fail('const', `値は ${JSON.stringify(s.const)} でなければなりません`);
    if (Array.isArray(s.enum) && !s.enum.some((x: unknown) => deepEqual(v, x))) fail('enum', `値は ${JSON.stringify(s.enum)} のどれかでなければなりません`);
    if (s.type !== undefined) {
      const types: string[] = Array.isArray(s.type) ? s.type : [s.type];
      for (const t of types) if (!['null', 'boolean', 'object', 'array', 'number', 'integer', 'string'].includes(t)) throw new SchemaError(`未知の type です: ${String(t)}`);
      if (!types.some((t) => matchesType(v, t))) fail('type', `型は ${types.join(' または ')} でなければなりません（実際: ${typeOf(v)}）`);
    }
    if (typeof v === 'number') {
      if (typeof s.minimum === 'number' && v < s.minimum) fail('minimum', `${s.minimum} 以上でなければなりません`);
      if (typeof s.maximum === 'number' && v > s.maximum) fail('maximum', `${s.maximum} 以下でなければなりません`);
      if (typeof s.exclusiveMinimum === 'number' && v <= s.exclusiveMinimum) fail('exclusiveMinimum', `${s.exclusiveMinimum} より大きくなければなりません`);
      if (typeof s.exclusiveMaximum === 'number' && v >= s.exclusiveMaximum) fail('exclusiveMaximum', `${s.exclusiveMaximum} より小さくなければなりません`);
      if (typeof s.multipleOf === 'number') {
        if (!(s.multipleOf > 0)) throw new SchemaError('multipleOf は正の数です');
        const q = v / s.multipleOf;
        if (!Number.isFinite(q) || Math.abs(q - Math.round(q)) > 1e-9 * Math.max(1, Math.abs(q))) fail('multipleOf', `${s.multipleOf} の倍数でなければなりません`);
      }
    }
    if (typeof v === 'string') {
      const len = codePoints(v);
      if (typeof s.minLength === 'number' && len < s.minLength) fail('minLength', `${s.minLength} 文字以上でなければなりません（実際: ${len}）`);
      if (typeof s.maxLength === 'number' && len > s.maxLength) fail('maxLength', `${s.maxLength} 文字以下でなければなりません（実際: ${len}）`);
      if (typeof s.pattern === 'string' && !re(s.pattern).test(v)) fail('pattern', `パターン ${s.pattern} に一致しません`);
      if (options.formats && typeof s.format === 'string' && own(FORMATS, s.format) && !FORMATS[s.format]!(v)) fail('format', `${s.format} の形式ではありません`);
    }
    if (Array.isArray(v)) {
      if (typeof s.minItems === 'number' && v.length < s.minItems) fail('minItems', `${s.minItems} 個以上必要です（実際: ${v.length}）`);
      if (typeof s.maxItems === 'number' && v.length > s.maxItems) fail('maxItems', `${s.maxItems} 個以下でなければなりません（実際: ${v.length}）`);
      if (s.uniqueItems === true) {
        outer: for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (deepEqual(v[i], v[j])) { fail('uniqueItems', `要素が重複しています（${i} 番目と ${j} 番目）`); break outer; }
      }
      const prefix: Schema[] = Array.isArray(s.prefixItems) ? s.prefixItems : [];
      v.forEach((item, i) => {
        const child = i < prefix.length ? prefix[i]! : s.items;
        if (child !== undefined) check(child, item, path.concat(i), i < prefix.length ? `${sp}/prefixItems/${i}` : `${sp}/items`, errors, depth + 1);
      });
      if (s.contains !== undefined) {
        const hits = v.filter((item) => { const e: ValidationIssue[] = []; check(s.contains, item, path, `${sp}/contains`, e, depth + 1); return e.length === 0; }).length;
        const min = typeof s.minContains === 'number' ? s.minContains : 1;
        if (hits < min) fail('contains', `条件に合う要素が ${min} 個以上必要です（実際: ${hits}）`);
        if (typeof s.maxContains === 'number' && hits > s.maxContains) fail('maxContains', `条件に合う要素は ${s.maxContains} 個以下でなければなりません（実際: ${hits}）`);
      }
    }
    if (isObj(v)) {
      const keys = Object.keys(v);
      if (typeof s.minProperties === 'number' && keys.length < s.minProperties) fail('minProperties', `プロパティは ${s.minProperties} 個以上必要です`);
      if (typeof s.maxProperties === 'number' && keys.length > s.maxProperties) fail('maxProperties', `プロパティは ${s.maxProperties} 個以下でなければなりません`);
      if (Array.isArray(s.required)) for (const k of s.required) if (!own(v, k)) fail('required', `必須のプロパティがありません: ${k}`);
      const props = isObj(s.properties) ? s.properties : {};
      const patterns = isObj(s.patternProperties) ? Object.keys(s.patternProperties) : [];
      for (const k of keys) {
        let matched = false;
        if (own(props, k)) {
          matched = true;
          check(props[k] as Schema, v[k], path.concat(k), `${sp}/properties/${k}`, errors, depth + 1);
        }
        for (const p of patterns) if (re(p).test(k)) {
          matched = true;
          check((s.patternProperties as Record<string, Schema>)[p]!, v[k], path.concat(k), `${sp}/patternProperties/${p}`, errors, depth + 1);
        }
        if (!matched && s.additionalProperties !== undefined) {
          if (s.additionalProperties === false) fail('additionalProperties', `未定義のプロパティです: ${k}`);
          else check(s.additionalProperties, v[k], path.concat(k), `${sp}/additionalProperties`, errors, depth + 1);
        }
        if (s.propertyNames !== undefined) {
          const e: ValidationIssue[] = [];
          check(s.propertyNames, k, path.concat(k), `${sp}/propertyNames`, e, depth + 1);
          if (e.length) fail('propertyNames', `プロパティ名 ${JSON.stringify(k)} が条件に合いません`);
        }
      }
      if (isObj(s.dependentRequired)) for (const [k, deps] of Object.entries(s.dependentRequired)) if (own(v, k) && Array.isArray(deps)) for (const d of deps) if (!own(v, d as string)) fail('dependentRequired', `${k} があるときは ${d as string} も必要です`);
      if (isObj(s.dependentSchemas)) for (const [k, ds] of Object.entries(s.dependentSchemas)) if (own(v, k)) check(ds as Schema, v, path, `${sp}/dependentSchemas/${k}`, errors, depth + 1);
    }
    if (Array.isArray(s.allOf)) s.allOf.forEach((c: Schema, i: number) => check(c, v, path, `${sp}/allOf/${i}`, errors, depth + 1));
    if (Array.isArray(s.anyOf) && !s.anyOf.some((c: Schema, i: number) => sub(c, `anyOf/${i}`).length === 0)) fail('anyOf', 'anyOf のどれにも合いません');
    if (Array.isArray(s.oneOf)) {
      const ok = s.oneOf.filter((c: Schema, i: number) => sub(c, `oneOf/${i}`).length === 0).length;
      if (ok !== 1) fail('oneOf', ok === 0 ? 'oneOf のどれにも合いません' : `oneOf の ${ok} 個に合っています（ちょうど 1 個だけ合う必要があります）`);
    }
    if (s.not !== undefined && sub(s.not, 'not').length === 0) fail('not', 'not の条件に合ってしまいます');
    if (s.if !== undefined) {
      const ifOk = sub(s.if, 'if').length === 0;
      if (ifOk && s.then !== undefined) check(s.then, v, path, `${sp}/then`, errors, depth + 1);
      if (!ifOk && s.else !== undefined) check(s.else, v, path, `${sp}/else`, errors, depth + 1);
    }
  };
  // スキーマ自体の誤り（参照・正規表現）を、検証の前に洗い出す
  const lint = (s: unknown, sp: string, depth = 0): void => {
    if (depth > 200) throw new SchemaError('スキーマの入れ子が深すぎます');
    if (typeof s === 'boolean') return;
    if (!isObj(s)) throw new SchemaError(`スキーマはオブジェクトか真偽値です（${sp || '#'}）`);
    if (typeof s.$ref === 'string') resolveRef(s.$ref);
    if (typeof s.pattern === 'string') re(s.pattern);
    if (s.type !== undefined) for (const t of Array.isArray(s.type) ? s.type : [s.type]) if (!['null', 'boolean', 'object', 'array', 'number', 'integer', 'string'].includes(t)) throw new SchemaError(`未知の type です: ${String(t)}（${sp || '#'}）`);
    if (s.multipleOf !== undefined && !(typeof s.multipleOf === 'number' && s.multipleOf > 0)) throw new SchemaError(`multipleOf は正の数です（${sp || '#'}）`);
    if (isObj(s.patternProperties)) for (const p of Object.keys(s.patternProperties)) re(p);
    const visit = (child: unknown, p: string) => lint(child, p, depth + 1);
    for (const k of ['not', 'if', 'then', 'else', 'contains', 'items', 'additionalProperties', 'propertyNames']) if (s[k] !== undefined) visit(s[k], `${sp}/${k}`);
    for (const k of ['allOf', 'anyOf', 'oneOf', 'prefixItems']) if (Array.isArray(s[k])) (s[k] as unknown[]).forEach((c, i) => visit(c, `${sp}/${k}/${i}`));
    for (const k of ['properties', 'patternProperties', 'dependentSchemas', '$defs', 'definitions']) if (isObj(s[k])) for (const [n, c] of Object.entries(s[k] as object)) visit(c, `${sp}/${k}/${n}`);
  };
  lint(root, '');
  return (instance) => {
    const errors: ValidationIssue[] = [];
    check(root, instance, [], '', errors, 0);
    return { valid: errors.length === 0, errors };
  };
};
/** 1 回だけ検証したいとき用。 */
export const validateJson = (schema: Schema, instance: unknown, options?: SchemaOptions): ValidationResult => compileSchema(schema, options)(instance);
