/**
 * 総会・組合の議決の判定（定足数と、頭数・議決権の両方の割合）。マンション管理組合・協同組合・各種の組合向け。
 * - 出席は 本人・代理人（委任状）・書面（議決権行使書）のどれでも数える。同じ組合員の票は 1 つ（重複は例外）
 * - 普通決議（ORDINARY）: 組合員数・議決権の半数以上が出席（定足数）し、出席した組合員の過半数かつ出席した議決権の過半数が賛成
 * - 特別決議（SPECIAL）: 組合員総数の 3/4 以上かつ議決権総数の 3/4 以上が賛成（欠席・棄権は反対と同じ扱い）。建替え決議（REBUILD）は 4/5
 * - 「過半数」は半分を超える（同数は否決）、「以上」は等しくてもよい。割合は整数の分数で比べる（浮動小数点を使わない）
 * 規約で割合が違えば Rule を作る。議決権は整数（専有面積比・持分など）。
 */
export type Member = { id: string; /** 議決権の数（整数。1 戸 1 票なら 1） */ votes: number };
export type How = 'attend' | 'proxy' | 'written';
export type Choice = 'for' | 'against' | 'abstain';
export type Ballot = { memberId: string; how: How; vote: Choice };
/** [分子, 分母] */
export type Fraction = readonly [number, number];
export type Rule = {
  /** 定足数。出席した（書面・委任を含む）組合員数／議決権が、全体のこの割合以上 */
  quorum?: { members?: Fraction; votes?: Fraction };
  /** present = 出席した人の中での賛成の割合、all = 全員（欠席含む）の中での賛成の割合 */
  base: 'present' | 'all';
  threshold: Fraction;
  /** true なら「超」（過半数）、false なら「以上」。既定は false */
  strict?: boolean;
};
export const ORDINARY: Rule = { quorum: { members: [1, 2], votes: [1, 2] }, base: 'present', threshold: [1, 2], strict: true };
export const SPECIAL: Rule = { base: 'all', threshold: [3, 4] };
export const REBUILD: Rule = { base: 'all', threshold: [4, 5] };

export type Count = { total: number; present: number; for: number; against: number; abstain: number; absent: number };
export type Tally = {
  members: Count;
  votes: Count;
  quorum: { required: boolean; members: boolean; votes: boolean; met: boolean };
  /** 頭数・議決権それぞれが賛成の割合を満たしたか */
  approved: { members: boolean; votes: boolean };
  passed: boolean;
  reasons: string[];
};

const frac = (f: Fraction, name: string) => {
  if (!Number.isInteger(f[0]) || !Number.isInteger(f[1]) || f[0] < 0 || f[1] <= 0 || f[0] > f[1]) throw new RangeError(`${name} must be a fraction between 0 and 1`);
};
/** part/total が f 以上（strict なら超）か。整数で比べる。 */
const atLeast = (part: number, total: number, f: Fraction, strict = false) => (strict ? part * f[1] > total * f[0] : part * f[1] >= total * f[0]);

export function tally(members: readonly Member[], ballots: readonly Ballot[], rule: Rule): Tally {
  if (members.length === 0) throw new RangeError('members must not be empty');
  frac(rule.threshold, 'threshold');
  if (rule.quorum?.members) frac(rule.quorum.members, 'quorum.members');
  if (rule.quorum?.votes) frac(rule.quorum.votes, 'quorum.votes');
  const byId = new Map<string, Member>();
  for (const m of members) {
    if (!Number.isSafeInteger(m.votes) || m.votes < 1) throw new RangeError(`votes must be a positive integer: ${m.id}`);
    if (byId.has(m.id)) throw new RangeError(`duplicate member: ${m.id}`);
    byId.set(m.id, m);
  }
  const seen = new Set<string>();
  const mc: Count = { total: members.length, present: 0, for: 0, against: 0, abstain: 0, absent: 0 };
  const vc: Count = { total: members.reduce((s, m) => s + m.votes, 0), present: 0, for: 0, against: 0, abstain: 0, absent: 0 };
  for (const b of ballots) {
    const m = byId.get(b.memberId);
    if (!m) throw new RangeError(`unknown member: ${b.memberId}`);
    if (seen.has(b.memberId)) throw new RangeError(`duplicate ballot: ${b.memberId}`);
    seen.add(b.memberId);
    mc.present++; vc.present += m.votes;
    mc[b.vote]++; vc[b.vote] += m.votes;
  }
  mc.absent = mc.total - mc.present; vc.absent = vc.total - vc.present;

  const q = rule.quorum;
  const qm = !q?.members || atLeast(mc.present, mc.total, q.members);
  const qv = !q?.votes || atLeast(vc.present, vc.total, q.votes);
  const quorum = { required: Boolean(q?.members || q?.votes), members: qm, votes: qv, met: qm && qv };
  const baseM = rule.base === 'all' ? mc.total : mc.present;
  const baseV = rule.base === 'all' ? vc.total : vc.present;
  const approved = {
    members: baseM > 0 && atLeast(mc.for, baseM, rule.threshold, rule.strict),
    votes: baseV > 0 && atLeast(vc.for, baseV, rule.threshold, rule.strict),
  };
  const reasons: string[] = [];
  if (!qm) reasons.push('組合員数の定足数に達していない');
  if (!qv) reasons.push('議決権の定足数に達していない');
  if (quorum.met && !approved.members) reasons.push('賛成した組合員数が基準に満たない');
  if (quorum.met && !approved.votes) reasons.push('賛成の議決権が基準に満たない');
  return { members: mc, votes: vc, quorum, approved, passed: quorum.met && approved.members && approved.votes, reasons };
}
