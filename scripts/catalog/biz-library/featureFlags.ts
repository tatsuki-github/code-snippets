/**
 * 機能フラグの評価（段階リリース・テナント別の先行公開・緊急停止）
 *
 * 評価の順番（最初に当てはまったもので決まる）:
 * 1. enabled: false（緊急停止）→ offVariant
 * 2. 個別指定（overrides: 利用者 ID・テナント ID → variant）
 * 3. ルール（属性の条件をすべて満たしたら、そのルールの variant か割合配分）
 * 4. 既定の割合配分（rollout）→ どれにも入らなければ defaultVariant
 *
 * - 割合配分は「フラグのキー + 利用者のキー」の FNV-1a ハッシュで 0〜9999 に振り分ける。同じ人は常に同じ結果になり、
 *   割合を 10% → 30% に増やしても、すでに入っていた人は外れない
 * - 結果には reason（どの段階で決まったか）を付ける。ログ・問い合わせ対応での確認用
 * - フラグの定義は JSON で保存でき、評価は外部通信なしの純粋関数（Edge でも使える）
 */

export type Attr = string | number | boolean | string[] | undefined;
export interface FlagContext {
  /** 割合配分に使うキー（通常は利用者 ID） */
  key: string;
  tenantId?: string;
  attributes?: Record<string, Attr>;
}

export type Condition =
  | { attr: string; op: 'eq' | 'neq'; value: string | number | boolean }
  | { attr: string; op: 'in' | 'notIn'; values: (string | number)[] }
  | { attr: string; op: 'gte' | 'lte' | 'gt' | 'lt'; value: number }
  | { attr: string; op: 'semverGte'; value: string }
  | { attr: string; op: 'contains'; value: string };

export interface Rollout {
  /** variant → 割合（%）。合計 100 以下。残りは「当てはまらない」 */
  [variant: string]: number;
}

export interface FlagRule {
  id: string;
  when: Condition[];
  variant?: string;
  rollout?: Rollout;
}

export interface FlagDefinition<V extends string = string> {
  key: string;
  enabled: boolean;
  variants: V[];
  defaultVariant: V;
  offVariant: V;
  overrides?: { users?: Record<string, V>; tenants?: Record<string, V> };
  rules?: FlagRule[];
  rollout?: Rollout;
}

export type FlagReason = 'disabled' | 'user_override' | 'tenant_override' | `rule:${string}` | 'rollout' | 'default' | 'unknown_flag';

/** 0〜9999 のバケット（FNV-1a 32 bit） */
export function bucketOf(flagKey: string, key: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${flagKey}:${key}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 10000;
}

function pick(rollout: Rollout, bucket: number): string | null {
  let edge = 0;
  for (const [variant, pct] of Object.entries(rollout)) {
    edge += Math.round(pct * 100);
    if (bucket < edge) return variant;
  }
  return null;
}

const semverParts = (v: string) => v.replace(/^v/, '').split(/[.+-]/).slice(0, 3).map((x) => Number.parseInt(x, 10) || 0);
const semverGte = (a: string, b: string) => {
  const [x, y] = [semverParts(a), semverParts(b)];
  for (let i = 0; i < 3; i++) if (x[i]! !== y[i]!) return x[i]! > y[i]!;
  return true;
};

export function matches(c: Condition, ctx: FlagContext): boolean {
  const v = c.attr === 'tenantId' ? ctx.tenantId : c.attr === 'key' ? ctx.key : ctx.attributes?.[c.attr];
  if (v === undefined) return c.op === 'neq' || c.op === 'notIn'; // 属性が無い人は「〜でない」にだけ当てはまる
  switch (c.op) {
    case 'eq':
      return v === c.value;
    case 'neq':
      return v !== c.value;
    case 'in':
      return Array.isArray(v) ? v.some((x) => c.values.includes(x)) : c.values.includes(v as string | number);
    case 'notIn':
      return Array.isArray(v) ? !v.some((x) => c.values.includes(x)) : !c.values.includes(v as string | number);
    case 'contains':
      return Array.isArray(v) ? v.includes(c.value) : String(v).includes(c.value);
    case 'semverGte':
      return typeof v === 'string' && semverGte(v, c.value);
    default:
      if (typeof v !== 'number') return false;
      return c.op === 'gte' ? v >= c.value : c.op === 'lte' ? v <= c.value : c.op === 'gt' ? v > c.value : v < c.value;
  }
}

export function evaluateFlag<V extends string>(flag: FlagDefinition<V>, ctx: FlagContext): { variant: V; reason: FlagReason } {
  const valid = (v: string | undefined | null): v is V => !!v && (flag.variants as string[]).includes(v);
  if (!flag.enabled) return { variant: flag.offVariant, reason: 'disabled' };
  const u = flag.overrides?.users?.[ctx.key];
  if (valid(u)) return { variant: u, reason: 'user_override' };
  const t = ctx.tenantId ? flag.overrides?.tenants?.[ctx.tenantId] : undefined;
  if (valid(t)) return { variant: t, reason: 'tenant_override' };
  const bucket = bucketOf(flag.key, ctx.key);
  for (const rule of flag.rules ?? []) {
    if (!rule.when.every((c) => matches(c, ctx))) continue;
    const v = rule.variant ?? (rule.rollout ? pick(rule.rollout, bucket) : null);
    if (valid(v)) return { variant: v, reason: `rule:${rule.id}` };
  }
  const r = flag.rollout ? pick(flag.rollout, bucket) : null;
  if (valid(r)) return { variant: r, reason: 'rollout' };
  return { variant: flag.defaultVariant, reason: 'default' };
}

/** 定義の誤りを保存前に見つける（存在しない variant・割合の合計超過・重複したルール ID） */
export function validateFlag(flag: FlagDefinition): string[] {
  const errors: string[] = [];
  const has = (v: string) => flag.variants.includes(v);
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(flag.key)) errors.push('key は英小文字・数字・._- の 64 文字以内');
  if (new Set(flag.variants).size !== flag.variants.length) errors.push('variants が重複しています');
  for (const [name, v] of [['defaultVariant', flag.defaultVariant], ['offVariant', flag.offVariant]] as const) if (!has(v)) errors.push(`${name} "${v}" は variants にありません`);
  const checkRollout = (r: Rollout | undefined, where: string) => {
    if (!r) return;
    const total = Object.values(r).reduce((a, b) => a + b, 0);
    if (Object.values(r).some((p) => !(p >= 0))) errors.push(`${where}: 割合は 0 以上`);
    if (total > 100.0001) errors.push(`${where}: 割合の合計が 100 を超えています（${total}）`);
    for (const v of Object.keys(r)) if (!has(v)) errors.push(`${where}: variant "${v}" は variants にありません`);
  };
  checkRollout(flag.rollout, 'rollout');
  const ids = new Set<string>();
  for (const rule of flag.rules ?? []) {
    if (ids.has(rule.id)) errors.push(`ルール ID "${rule.id}" が重複しています`);
    ids.add(rule.id);
    if (rule.variant && !has(rule.variant)) errors.push(`rule:${rule.id}: variant "${rule.variant}" は variants にありません`);
    if (!rule.variant && !rule.rollout) errors.push(`rule:${rule.id}: variant か rollout が必要です`);
    checkRollout(rule.rollout, `rule:${rule.id}`);
  }
  for (const [kind, map] of Object.entries(flag.overrides ?? {})) for (const [k, v] of Object.entries(map ?? {})) if (!has(v)) errors.push(`overrides.${kind}.${k}: variant "${v}" は variants にありません`);
  return errors;
}

/** 複数フラグをまとめて評価する（画面の初期表示でクライアントへ渡す用）。未定義のフラグは fallback */
export function evaluateAll(flags: FlagDefinition[], ctx: FlagContext, keys: string[], fallback = 'off'): Record<string, { variant: string; reason: FlagReason }> {
  const byKey = new Map(flags.map((f) => [f.key, f]));
  return Object.fromEntries(keys.map((k) => {
    const f = byKey.get(k);
    return [k, f ? evaluateFlag(f, ctx) : { variant: fallback, reason: 'unknown_flag' as const }];
  }));
}
