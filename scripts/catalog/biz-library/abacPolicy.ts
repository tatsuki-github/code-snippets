// 属性ベースのアクセス制御（ABAC）。ロールだけでは書けない「自分の部署の・下書きの文書だけ編集できる」「営業時間内の社内ネットワークからだけ」を規則で書く。
// - 規則は JSON で保存できる形（条件は演算子とパス）。コードを eval しない
// - 拒否の規則が一つでも当たれば拒否（deny-overrides）。どれにも当たらなければ拒否（既定で閉じる）
// - 判定の理由（当たった規則・外れた条件）を返す。監査ログと「なぜ見られないのか」の調査に使う
// - 属性のパスは subject.* / resource.* / action / env.* 。値に { ref: 'subject.dept' } と書けば属性どうしを比べられる

export type Value = string | number | boolean | null | Value[] | { ref: string };
export type Cond =
  | { all: Cond[] }
  | { any: Cond[] }
  | { not: Cond }
  | { attr: string; op: 'eq' | 'ne' | 'lt' | 'lte' | 'gt' | 'gte' | 'in' | 'notIn' | 'contains' | 'exists' | 'startsWith' | 'between' | 'cidr'; value?: Value };
export type Rule = { id: string; effect: 'allow' | 'deny'; actions: string[]; resourceType?: string | string[]; when?: Cond; description?: string };
export type Policy = { version: 1; rules: Rule[] };
export type Request = { subject: Record<string, unknown>; resource: Record<string, unknown> & { type?: string }; action: string; env?: Record<string, unknown> };
export type Decision = { allowed: boolean; matched: string | null; reason: string; trace: { rule: string; effect: Rule['effect']; applied: boolean; failed?: string }[] };

export class PolicyError extends Error {}

const OPS = new Set(['eq', 'ne', 'lt', 'lte', 'gt', 'gte', 'in', 'notIn', 'contains', 'exists', 'startsWith', 'between', 'cidr']);

/** 保存された規則（JSON）を読み込む前に形を確かめる */
export function validatePolicy(p: unknown): Policy {
  const fail = (m: string) => {
    throw new PolicyError(m);
  };
  if (!p || typeof p !== 'object' || (p as Policy).version !== 1 || !Array.isArray((p as Policy).rules)) fail('version: 1 と rules の配列が必要');
  const ids = new Set<string>();
  const checkCond = (c: unknown, where: string, depth: number): void => {
    if (depth > 20) fail(`${where}: 条件の入れ子が深すぎる`);
    if (!c || typeof c !== 'object') return fail(`${where}: 条件がオブジェクトではない`);
    const o = c as Record<string, unknown>;
    if ('all' in o || 'any' in o) {
      const list = (o.all ?? o.any) as unknown;
      if (!Array.isArray(list) || !list.length) fail(`${where}: all / any は空でない配列`);
      (list as unknown[]).forEach((x, i) => checkCond(x, `${where}[${i}]`, depth + 1));
    } else if ('not' in o) checkCond(o.not, `${where}.not`, depth + 1);
    else {
      if (typeof o.attr !== 'string' || !/^(subject|resource|env)(\.[A-Za-z0-9_]+)+$|^action$/.test(o.attr)) fail(`${where}: attr は subject.* / resource.* / env.* / action`);
      if (typeof o.op !== 'string' || !OPS.has(o.op)) fail(`${where}: 知らない演算子 ${String(o.op)}`);
      if (o.op !== 'exists' && !('value' in o)) fail(`${where}: value が無い`);
    }
  };
  for (const r of (p as Policy).rules) {
    if (!r.id || ids.has(r.id)) fail(`規則の id が無いか重複: ${r.id}`);
    ids.add(r.id);
    if (r.effect !== 'allow' && r.effect !== 'deny') fail(`${r.id}: effect は allow / deny`);
    if (!Array.isArray(r.actions) || !r.actions.length) fail(`${r.id}: actions が空`);
    if (r.when) checkCond(r.when, r.id, 0);
  }
  return p as Policy;
}

function get(req: Request, path: string): unknown {
  if (path === 'action') return req.action;
  const [root, ...rest] = path.split('.');
  let cur: unknown = root === 'subject' ? req.subject : root === 'resource' ? req.resource : root === 'env' ? (req.env ?? {}) : undefined;
  for (const k of rest) {
    if (cur === null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, k)) return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

const resolve = (req: Request, v: Value | undefined): unknown =>
  v && typeof v === 'object' && !Array.isArray(v) && 'ref' in v ? get(req, v.ref) : Array.isArray(v) ? v.map((x) => resolve(req, x)) : v;

const ipv4 = (s: string) => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0;
};
const inCidr = (ip: unknown, cidr: unknown) => {
  if (typeof ip !== 'string' || typeof cidr !== 'string') return false;
  const [net, bitsS] = cidr.split('/');
  const a = ipv4(ip),
    n = ipv4(net ?? ''),
    bits = Number(bitsS ?? 32);
  if (a === null || n === null || !(bits >= 0 && bits <= 32)) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (a & mask) === (n & mask);
};

const cmp = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string');

/** 条件を評価し、外れた条件の説明を返す（当たれば null） */
function evalCond(c: Cond, req: Request): string | null {
  if ('all' in c) {
    for (const x of c.all) {
      const f = evalCond(x, req);
      if (f) return f;
    }
    return null;
  }
  if ('any' in c) {
    const fs = c.any.map((x) => evalCond(x, req));
    return fs.some((f) => f === null) ? null : `いずれにも当たらない（${fs.join(' / ')}）`;
  }
  if ('not' in c) return evalCond(c.not, req) === null ? 'not の中が当たった' : null;
  const a = get(req, c.attr);
  const b = resolve(req, c.value);
  const show = (v: unknown) => JSON.stringify(v) ?? 'undefined';
  const ok = (() => {
    // 属性が無いときは exists 以外すべて外れ（ne / notIn でも当たらない: 情報が無いのに許可しない）
    if (c.op === 'exists') return a !== undefined && a !== null;
    if (a === undefined || a === null) return false;
    switch (c.op) {
      case 'eq':
        return a === b;
      case 'ne':
        return b !== undefined && a !== b;
      case 'lt':
        return cmp(a, b) && (a as number) < (b as number);
      case 'lte':
        return cmp(a, b) && (a as number) <= (b as number);
      case 'gt':
        return cmp(a, b) && (a as number) > (b as number);
      case 'gte':
        return cmp(a, b) && (a as number) >= (b as number);
      case 'in':
        return Array.isArray(b) && b.includes(a);
      case 'notIn':
        return Array.isArray(b) && !b.includes(a);
      case 'contains':
        return Array.isArray(a) ? (Array.isArray(b) ? b.every((x) => a.includes(x)) : a.includes(b)) : typeof a === 'string' && typeof b === 'string' && a.includes(b);
      case 'startsWith':
        return typeof a === 'string' && typeof b === 'string' && a.startsWith(b);
      case 'between':
        return Array.isArray(b) && b.length === 2 && cmp(a, b[0]) && cmp(a, b[1]) && (a as number) >= (b[0] as number) && (a as number) <= (b[1] as number);
      case 'cidr':
        return (Array.isArray(b) ? b : [b]).some((x) => inCidr(a, x));
    }
  })();
  return ok ? null : `${c.attr}=${show(a)} が ${c.op} ${show(b)} を満たさない`;
}

const actionMatch = (pattern: string, action: string) => pattern === '*' || pattern === action || (pattern.endsWith(':*') && action.startsWith(pattern.slice(0, -1)));

export function evaluate(policy: Policy, req: Request): Decision {
  const trace: Decision['trace'] = [];
  let allow: Rule | null = null;
  for (const r of policy.rules) {
    if (!r.actions.some((p) => actionMatch(p, req.action))) continue;
    const types = r.resourceType === undefined ? null : ([] as string[]).concat(r.resourceType);
    if (types && !types.includes(String(req.resource.type))) continue;
    const failed = r.when ? evalCond(r.when, req) : null;
    trace.push({ rule: r.id, effect: r.effect, applied: failed === null, ...(failed ? { failed } : {}) });
    if (failed !== null) continue;
    if (r.effect === 'deny') return { allowed: false, matched: r.id, reason: `拒否の規則 ${r.id} に当たった${r.description ? `（${r.description}）` : ''}`, trace };
    allow ??= r;
  }
  if (allow) return { allowed: true, matched: allow.id, reason: `許可の規則 ${allow.id} に当たった`, trace };
  return {
    allowed: false,
    matched: null,
    reason: trace.some((t) => t.effect === 'allow') ? '許可の規則の条件を満たさない' : `操作 ${req.action} に当てはまる規則が無い（既定で拒否）`,
    trace,
  };
}

/** 一覧の絞り込み用: 候補のうち許可されるものだけ（件数が多いなら DB の条件に落とすこと） */
export const filterAllowed = <R extends Request['resource']>(policy: Policy, subject: Request['subject'], action: string, resources: R[], env?: Request['env']) =>
  resources.filter((resource) => evaluate(policy, { subject, resource, action, env }).allowed);
