/** LLM の出力から JSON を取り出して検証し、不正なら検証エラーを伝えて再生成させる。小さな JSON Schema 互換バリデーター付き（外部ライブラリ不要）。 */
export type Schema = {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null';
  enum?: readonly unknown[];
  properties?: Record<string, Schema>;
  required?: readonly string[];
  additionalProperties?: boolean;
  items?: Schema;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
  nullable?: boolean;
};

/** 検証エラーの一覧（空なら OK）。パスは $.a.b[0] 形式。 */
export function validateSchema(value: unknown, schema: Schema, path = '$'): string[] {
  if (value === null && schema.nullable) return [];
  const errs: string[] = [];
  const t = schema.type;
  const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (t && !(t === actual || (t === 'integer' && Number.isInteger(value)))) return [`${path}: expected ${t} but got ${actual}`];
  if (schema.enum && !schema.enum.some((e) => Object.is(e, value))) errs.push(`${path}: must be one of ${JSON.stringify(schema.enum)}`);
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errs.push(`${path}: shorter than ${schema.minLength}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errs.push(`${path}: longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${path}: does not match ${schema.pattern}`);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) errs.push(`${path}: must be finite`);
    if (schema.minimum !== undefined && value < schema.minimum) errs.push(`${path}: less than ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errs.push(`${path}: greater than ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errs.push(`${path}: fewer than ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errs.push(`${path}: more than ${schema.maxItems} items`);
    if (schema.items) value.forEach((v, i) => errs.push(...validateSchema(v, schema.items!, `${path}[${i}]`)));
  }
  if (actual === 'object') {
    const obj = value as Record<string, unknown>;
    for (const r of schema.required ?? []) if (!Object.hasOwn(obj, r)) errs.push(`${path}.${r}: required`);
    for (const [k, sub] of Object.entries(schema.properties ?? {})) if (Object.hasOwn(obj, k)) errs.push(...validateSchema(obj[k], sub, `${path}.${k}`));
    if (schema.additionalProperties === false) for (const k of Object.keys(obj)) if (!Object.hasOwn(schema.properties ?? {}, k)) errs.push(`${path}.${k}: unexpected property`);
  }
  return errs;
}

/** コードフェンス・前置き文・後書きを許容して、最初の完結した JSON オブジェクト/配列を取り出す。見つからなければ null。 */
export function extractJson(text: string): unknown | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidates = fenced ? [fenced[1]!, text] : [text];
  for (const src of candidates) {
    const next = (from: number) => {
      const m = /[{[]/.exec(src.slice(from));
      return m ? from + m.index : -1;
    };
    // 閉じられない '{' が大量にある入力で二乗時間にならないよう、試す開始位置を制限する
    for (let start = next(0), tries = 0; start >= 0 && tries < 100; start = next(start + 1), tries++) {
      const end = matchEnd(src, start);
      if (end < 0) continue;
      try {
        return JSON.parse(src.slice(start, end + 1));
      } catch {
        /* 次の開始位置を試す */
      }
    }
  }
  return null;
}
/** 文字列リテラル内の括弧を無視して、対応する閉じ括弧の位置を返す。 */
function matchEnd(s: string, start: number): number {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i]!;
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export class StructuredOutputError extends Error {
  constructor(message: string, public readonly lastText: string, public readonly errors: string[]) {
    super(message);
    this.name = 'StructuredOutputError';
  }
}
export type Ask = (prompt: string) => Promise<string>;

/** ask(prompt) -> モデルのテキスト。検証（スキーマ + 任意の validate）に失敗したらエラー内容を添えて retries 回まで再依頼する。 */
export async function generateStructured<T>(ask: Ask, prompt: string, schema: Schema, o: { retries?: number; validate?: (value: T) => string[] } = {}): Promise<T> {
  let last = '';
  let errors: string[] = [];
  let current = `${prompt}\n\n次の JSON スキーマに従う JSON のみを出力してください。説明文は不要です。\n${JSON.stringify(schema)}`;
  for (let i = 0; i <= (o.retries ?? 2); i++) {
    last = await ask(current);
    const json = extractJson(last);
    errors = json === null ? ['出力から JSON を取り出せませんでした'] : validateSchema(json, schema);
    // スキーマで表せない検証（引用が原文に実在するか、ID が依頼した一覧と一致するか、合計が合うか 等）。エラーは再生成の指示に含まれる
    if (json !== null && errors.length === 0 && o.validate) errors = o.validate(json as T);
    if (json !== null && errors.length === 0) return json as T;
    current = `${prompt}\n\n前回の出力は無効でした。\n問題点:\n- ${errors.slice(0, 10).join('\n- ')}\n\nスキーマ: ${JSON.stringify(schema)}\nJSON のみを出力し直してください。`;
  }
  throw new StructuredOutputError('structured output validation failed', last, errors);
}
