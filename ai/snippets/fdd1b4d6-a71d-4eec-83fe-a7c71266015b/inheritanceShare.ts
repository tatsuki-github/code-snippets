/**
 * 民法の法定相続分の計算（相続人の順位・配偶者の割合・代襲相続・半血の兄弟姉妹・相続放棄）。外部ライブラリ不要。
 * 配偶者は常に相続人。第 1 順位は子（子が亡くなっていれば孫など直系卑属が代襲）、いなければ第 2 順位の直系尊属（親等の近い生存者）、
 * いなければ第 3 順位の兄弟姉妹（亡くなっていればその子が代襲。一代限り。半血は全血の 2 分の 1）。
 * 配偶者の割合: 子と 2 分の 1、直系尊属と 3 分の 2、兄弟姉妹と 4 分の 3。相続放棄した人は初めから相続人でなかったものとして扱い、代襲もしない。
 * 結果は約分した分数（分子・分母）。遺言・遺留分・特別受益・寄与分は扱わない。
 */
export class InheritanceError extends Error {}
const fail = (m: string): never => { throw new InheritanceError(m); };

export type Descendant = { id: string; alive: boolean; renounced?: boolean; /** 亡くなっている（または欠格・廃除の）人の直系卑属。代わりに相続する。 */ descendants?: readonly Descendant[] };
export type Ascendant = { id: string; alive: boolean; renounced?: boolean; /** 親等（1 = 父母、2 = 祖父母 …）。 */ degree: number };
export type Sibling = { id: string; alive: boolean; renounced?: boolean; halfBlood?: boolean; children?: readonly { id: string; alive: boolean; renounced?: boolean }[] };
export type Family = { spouse?: { id: string; renounced?: boolean }; children?: readonly Descendant[]; ascendants?: readonly Ascendant[]; siblings?: readonly Sibling[] };
export type Share = { id: string; role: 'spouse' | 'child' | 'descendant' | 'ascendant' | 'sibling' | 'nephew'; numerator: number; denominator: number };

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
type Frac = [number, number];
const mul = (a: Frac, b: Frac): Frac => { const n = a[0] * b[0], d = a[1] * b[1], g = gcd(n, d) || 1; return [n / g, d / g]; };

function checkIds(family: Family) {
  const ids: string[] = [];
  const walk = (x: Descendant) => { ids.push(x.id); x.descendants?.forEach(walk); };
  if (family.spouse) ids.push(family.spouse.id);
  family.children?.forEach(walk);
  family.ascendants?.forEach((a) => { ids.push(a.id); if (!Number.isInteger(a.degree) || a.degree < 1) fail('親等は 1 以上の整数で指定してください'); });
  family.siblings?.forEach((s) => { ids.push(s.id); s.children?.forEach((c) => ids.push(c.id)); });
  if (ids.some((id) => !id) || new Set(ids).size !== ids.length) fail('相続人の識別子が空または重複しています');
}

/** 子の系統（代襲を含む）で、取り分 portion を等分して配る。 */
function distribute(list: readonly Descendant[], portion: Frac, out: Share[], depth: number): void {
  const lines = list.filter((x) => !x.renounced && (x.alive || (x.descendants ?? []).some(hasHeir)));
  if (!lines.length) return;
  const each = mul(portion, [1, lines.length]);
  for (const x of lines) {
    if (x.alive) out.push({ id: x.id, role: depth === 0 ? 'child' : 'descendant', numerator: each[0], denominator: each[1] });
    else distribute(x.descendants ?? [], each, out, depth + 1);
  }
}
const hasHeir = (x: Descendant): boolean => !x.renounced && (x.alive || (x.descendants ?? []).some(hasHeir));

export function legalShares(family: Family): Share[] {
  checkIds(family);
  const spouse = family.spouse && !family.spouse.renounced ? family.spouse : null;
  const children = family.children ?? [];
  const out: Share[] = [];
  let rest: Frac = [1, 1];
  const addSpouse = (portion: Frac) => { out.push({ id: spouse!.id, role: 'spouse', numerator: portion[0], denominator: portion[1] }); };

  if (children.some(hasHeir)) {
    if (spouse) { addSpouse([1, 2]); rest = [1, 2]; }
    distribute(children, rest, out, 0);
    return out;
  }
  const alive = (family.ascendants ?? []).filter((a) => a.alive && !a.renounced);
  if (alive.length) {
    const nearest = Math.min(...alive.map((a) => a.degree));
    const group = alive.filter((a) => a.degree === nearest);
    if (spouse) { addSpouse([2, 3]); rest = [1, 3]; }
    const each = mul(rest, [1, group.length]);
    for (const a of group) out.push({ id: a.id, role: 'ascendant', numerator: each[0], denominator: each[1] });
    return out;
  }
  const lines = (family.siblings ?? []).filter((s) => !s.renounced && (s.alive || (s.children ?? []).some((c) => c.alive && !c.renounced)));
  if (lines.length) {
    if (spouse) { addSpouse([3, 4]); rest = [1, 4]; }
    const weight = (s: Sibling) => (s.halfBlood ? 1 : 2);
    const total = lines.reduce((sum, s) => sum + weight(s), 0);
    for (const s of lines) {
      const portion = mul(rest, [weight(s), total]);
      if (s.alive) out.push({ id: s.id, role: 'sibling', numerator: portion[0], denominator: portion[1] });
      else {
        const heirs = (s.children ?? []).filter((c) => c.alive && !c.renounced);
        const each = mul(portion, [1, heirs.length]);
        for (const c of heirs) out.push({ id: c.id, role: 'nephew', numerator: each[0], denominator: each[1] });
      }
    }
    return out;
  }
  if (spouse) { addSpouse([1, 1]); return out; }
  return out; // 相続人なし（相続人不存在）
}

/** 遺産額に分数を掛けた金額（1 円未満切り捨て。端数の配分は遺産分割協議で決める）。 */
export function amountOf(share: Pick<Share, 'numerator' | 'denominator'>, estate: number): number {
  if (!Number.isSafeInteger(estate) || estate < 0) fail('遺産額は 0 以上の整数（円）で指定してください');
  return Math.floor((estate * share.numerator) / share.denominator);
}
