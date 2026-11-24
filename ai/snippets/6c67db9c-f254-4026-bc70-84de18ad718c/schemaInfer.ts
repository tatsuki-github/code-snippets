/**
 * JSON のサンプルからスキーマを推定する（外部 API の応答・ログ・NoSQL のデータの型を知る）
 *
 * - 複数のサンプルを合わせて、項目ごとの型（string / integer / number / boolean / null / object / array）、
 *   必須か（全サンプルに現れたか）、文字列の書式（date / date-time / email / uri / uuid）、少数の値しか出ない項目の enum を推定する
 * - 型が混ざれば和集合（["string", "null"] など）。integer と number が混ざれば number
 * - 出力は JSON Schema（draft 2020-12）と TypeScript の型定義の 2 種類
 * - 配列の要素も同じ規則で合わせる。サンプル数・深さに上限を設ける
 */

type Kind = 'string' | 'integer' | 'number' | 'boolean' | 'null' | 'object' | 'array';

interface Node {
  kinds: Set<Kind>;
  seen: number;
  props: Map<string, Node>;
  /** object として現れた回数（必須かどうかの分母） */
  objects: number;
  items?: Node;
  formats: Map<string, number>;
  strings: number;
  values: Map<string, number>;
  tooMany: boolean;
}

const newNode = (): Node => ({ kinds: new Set(), seen: 0, props: new Map(), objects: 0, formats: new Map(), strings: 0, values: new Map(), tooMany: false });

const FORMATS: [string, RegExp][] = [
  ['date-time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/],
  ['date', /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/],
  ['uuid', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ['email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ['uri', /^https?:\/\/\S+$/i],
];

export interface InferOptions {
  /** 異なる値がこれ以下で、サンプルが十分あれば enum にする */
  enumMax?: number;
  enumMinSamples?: number;
  maxDepth?: number;
}

function add(node: Node, v: unknown, depth: number, opts: Required<InferOptions>) {
  node.seen++;
  if (v === null || v === undefined) return void node.kinds.add('null');
  if (typeof v === 'boolean') return void node.kinds.add('boolean');
  if (typeof v === 'number') return void node.kinds.add(Number.isInteger(v) ? 'integer' : 'number');
  if (typeof v === 'string') {
    node.kinds.add('string');
    node.strings++;
    const f = FORMATS.find(([, re]) => re.test(v));
    if (f) node.formats.set(f[0], (node.formats.get(f[0]) ?? 0) + 1);
    if (!node.tooMany && v.length <= 40) {
      node.values.set(v, (node.values.get(v) ?? 0) + 1);
      if (node.values.size > opts.enumMax) node.tooMany = true;
    } else node.tooMany = true;
    return;
  }
  if (depth >= opts.maxDepth) return void node.kinds.add(Array.isArray(v) ? 'array' : 'object');
  if (Array.isArray(v)) {
    node.kinds.add('array');
    node.items ??= newNode();
    for (const x of v) add(node.items, x, depth + 1, opts);
    return;
  }
  node.kinds.add('object');
  node.objects++;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    let child = node.props.get(k);
    if (!child) node.props.set(k, (child = newNode()));
    add(child, x, depth + 1, opts);
  }
}

export interface Inferred {
  root: Node;
  samples: number;
  opts: Required<InferOptions>;
}

export function inferSchema(samples: Iterable<unknown>, options: InferOptions = {}): Inferred {
  const opts = { enumMax: 8, enumMinSamples: 20, maxDepth: 20, ...options };
  const root = newNode();
  let n = 0;
  for (const s of samples) {
    add(root, s, 0, opts);
    n++;
  }
  return { root, samples: n, opts };
}

const kindsOf = (node: Node): Kind[] => {
  const k = new Set(node.kinds);
  if (k.has('integer') && k.has('number')) k.delete('integer');
  return [...k].sort();
};

const formatOf = (node: Node) => {
  if (!node.strings) return undefined;
  for (const [f, n] of node.formats) if (n === node.strings) return f;
  return undefined;
};

const enumOf = (node: Node, opts: Required<InferOptions>) =>
  !node.tooMany && node.strings >= opts.enumMinSamples && node.values.size > 0 && node.values.size <= opts.enumMax && !formatOf(node) ? [...node.values.keys()].sort() : undefined;

/** JSON Schema（draft 2020-12）にする */
export function toJsonSchema(inf: Inferred, title?: string): Record<string, unknown> {
  const conv = (node: Node): Record<string, unknown> => {
    const kinds = kindsOf(node);
    const s: Record<string, unknown> = {};
    if (kinds.length === 0) return {};
    s.type = kinds.length === 1 ? kinds[0] : kinds;
    const fmt = formatOf(node);
    if (fmt) s.format = fmt;
    const en = enumOf(node, inf.opts);
    if (en) s.enum = kinds.includes('null') ? [...en, null] : en;
    if (kinds.includes('object')) {
      s.properties = Object.fromEntries([...node.props].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, c]) => [k, conv(c)]));
      const required = [...node.props].filter(([, c]) => c.seen === node.objects).map(([k]) => k).sort();
      if (required.length) s.required = required;
    }
    if (kinds.includes('array')) s.items = node.items ? conv(node.items) : {};
    return s;
  };
  return { $schema: 'https://json-schema.org/draft/2020-12/schema', ...(title ? { title } : {}), ...conv(inf.root) };
}

const ident = (k: string) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k));

/** TypeScript の型定義にする */
export function toTypeScript(inf: Inferred, name = 'Root'): string {
  const conv = (node: Node, indent: string): string => {
    const parts: string[] = [];
    const en = enumOf(node, inf.opts);
    for (const k of kindsOf(node)) {
      if (k === 'string') parts.push(en ? en.map((v) => JSON.stringify(v)).join(' | ') : 'string');
      else if (k === 'integer' || k === 'number') parts.push('number');
      else if (k === 'boolean' || k === 'null') parts.push(k);
      else if (k === 'array') {
        const inner = node.items ? conv(node.items, indent) : 'unknown';
        parts.push(/[|&]/.test(inner) && !inner.startsWith('{') ? `(${inner})[]` : `${inner}[]`);
      } else {
        const inner = indent + '  ';
        const lines = [...node.props].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k2, c]) => `${inner}${ident(k2)}${c.seen === node.objects ? '' : '?'}: ${conv(c, inner)};`);
        parts.push(lines.length ? `{\n${lines.join('\n')}\n${indent}}` : 'Record<string, unknown>');
      }
    }
    return [...new Set(parts)].join(' | ') || 'unknown';
  };
  return `export type ${name} = ${conv(inf.root, '')};\n`;
}
