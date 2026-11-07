import { canonicalize, hashOf } from './lib/canonicalJson';
import type { CaseInput } from './kernel/kernel';
import type { Json } from './lib/ruleExpr';
import { isTag } from './lib/ruleExpr';
import { normalizeCompanyName } from './lib/kana';
import { parseJpAmount } from './lib/money';
import { parseJpDate } from './lib/wareki';

/**
 * 入力正規化層（RFP B）。人が作った表記ゆれのある取込データ → 判定カーネルが読む決定論的な入力。
 * ここで「基準日の固定」「参照表の版固定」「マスタ照合」「期限超過の判定」を済ませる（カーネルは時刻も外部参照も持たない）。
 * 値は 確定（プレーン値）／未確定（{$state:'pending'}）／欠損（{$state:'missing'}） のどれかにし、黙って 0 や '' に置き換えない。
 */
export type Cell = string | number | boolean | null | undefined;
const PENDING_WORDS = /^(未定|未確定|確認中|調整中|tbd|\?|？)$/i;
const MISSING = { $state: 'missing' } as const;
const pending = (reason: string) => ({ $state: 'pending', reason }) as const;

export type NormalizeIssue = { path: string; message: string };

type Ctx = { issues: NormalizeIssue[] };
const tagOf = (c: Cell): { $state: 'missing' } | { $state: 'pending'; reason: string } | null => {
  if (c === undefined || c === null) return MISSING;
  if (typeof c === 'string') {
    const t = c.normalize('NFKC').trim();
    if (t === '') return MISSING;
    if (PENDING_WORDS.test(t)) return pending(t);
  }
  return null;
};

/** 金額（円・整数）。「1,000円」「¥1,000」「△500」「▲500」「(500)」「全角」を読む（parseJpAmount）。小数・単位違いは issue にして欠損扱い。 */
export function cellYen(c: Cell, ctx: Ctx, path: string): Json {
  const tag = tagOf(c);
  if (tag) return tag;
  if (typeof c === 'number') {
    if (!Number.isSafeInteger(c)) { ctx.issues.push({ path, message: '金額は整数の円で指定してください' }); return MISSING; }
    return c;
  }
  try { return parseJpAmount(String(c)); } catch { ctx.issues.push({ path, message: `金額として読めません: ${String(c)}` }); return MISSING; }
}

export function cellDate(c: Cell, ctx: Ctx, path: string): Json {
  const tag = tagOf(c);
  if (tag) return tag;
  try { return parseJpDate(String(c)); } catch (e) { ctx.issues.push({ path, message: `日付として読めません: ${String(c)}（${(e as Error).message}）` }); return MISSING; }
}

export function cellBool(c: Cell, ctx: Ctx, path: string): Json {
  const tag = tagOf(c);
  if (tag) return tag;
  if (typeof c === 'boolean') return c;
  const t = String(c).normalize('NFKC').trim().toLowerCase();
  if (['はい', 'yes', 'y', 'true', '1', '○', '〇', 'あり', '有'].includes(t)) return true;
  if (['いいえ', 'no', 'n', 'false', '0', '×', 'なし', '無'].includes(t)) return false;
  ctx.issues.push({ path, message: `はい／いいえ として読めません: ${String(c)}` });
  return MISSING;
}

export function cellText(c: Cell): Json {
  const tag = tagOf(c);
  return tag ?? String(c).normalize('NFC').trim();
}

const EVIDENCE_KINDS: Record<string, string> = { 残高確認書: 'bank_confirmation', 確認書: 'bank_confirmation', bank_confirmation: 'bank_confirmation', 契約書: 'contract', contract: 'contract', 返済予定表: 'schedule', schedule: 'schedule' };

// ---------------------------------------------------------------- 名寄せ（FR-22）
export type LenderMaster = { version: string; entries: Array<{ masterId: string; names: string[] }> };
/** 照合用の正規形。全角半角・かな・空白・法人格表記（(株)/株式会社）の違いを吸収する（normalizeCompanyName）。 */
export const lenderKey = (name: string): string => normalizeCompanyName(name);

export type MatchResult = { state: 'exact'; masterId: string; masterVersion: string } | { state: 'none'; masterVersion: string } | { $state: 'pending'; reason: string; candidates: string[] };
/** 一意に決まらない（複数候補）ものは「未確定」にする。最も近そうな候補を黙って選ばない。 */
export function matchLender(name: string, master: LenderMaster): MatchResult {
  const key = lenderKey(name);
  if (key === '') return { $state: 'pending', reason: '借入先名が空です', candidates: [] };
  const hits = master.entries.filter((e) => e.names.some((n) => lenderKey(n) === key)).map((e) => e.masterId).sort();
  const uniq = [...new Set(hits)];
  if (uniq.length === 1) return { state: 'exact', masterId: uniq[0] as string, masterVersion: master.version };
  if (uniq.length === 0) return { state: 'none', masterVersion: master.version };
  return { $state: 'pending', reason: `複数の候補: ${uniq.join(',')}`, candidates: uniq };
}

// ---------------------------------------------------------------- 取込データ → カーネル入力
export type RawEvidence = { refId?: Cell; kind?: Cell; balanceDate?: Cell; balance?: Cell; hash?: Cell; version?: Cell };
export type RawTask = { taskId?: Cell; status?: Cell; qualified?: Cell; dueDate?: Cell };
export type RawLender = {
  id?: Cell; name?: Cell; balance?: Cell; kind?: Cell; repaid?: Cell; relatedParty?: Cell; contractFrom?: Cell; contractTo?: Cell;
  evidences?: RawEvidence[]; reconciliations?: Array<{ amount?: Cell; note?: Cell }>; reviewTasks?: RawTask[];
  exclusions?: Array<{ ruleId?: Cell; status?: Cell; approvedBy?: Cell; approvalRef?: Cell }>;
};
export type RawCase = { caseId?: Cell; periodStart?: Cell; periodEnd?: Cell; materialityClass?: Cell; glTotal?: Cell; lenders?: RawLender[] };
export type ProcedureSets = { version: string; sets: Record<string, { approved: boolean; requiredKinds: string[] }> };
export type NormalizeContext = { asOf: string; master: LenderMaster; procedureSets: ProcedureSets };

const KIND_MAP: Record<string, string> = { 長期借入金: 'loan', 短期借入金: 'loan', 借入金: 'loan', 当座借越: 'overdraft', loan: 'loan', overdraft: 'overdraft' };

export function normalizeCase(raw: RawCase, nc: NormalizeContext): { input: CaseInput; issues: NormalizeIssue[] } {
  const ctx: Ctx = { issues: [] };
  const asOf = parseJpDate(nc.asOf);
  const items: CaseInput['items'] = [];
  const seen = new Map<string, number>();
  (raw.lenders ?? []).forEach((l, i) => {
    const p = `lenders[${i}]`;
    const nameTag = tagOf(l.name);
    const name = nameTag ? '' : String(l.name).normalize('NFC').trim();
    const idText = l.id !== undefined && l.id !== null && String(l.id).trim() !== '' ? String(l.id).normalize('NFKC').trim() : `row-${i + 1}`;
    if (seen.has(idText)) ctx.issues.push({ path: `${p}.id`, message: `借入先ID ${idText} が重複しています（${seen.get(idText)! + 1} 行目と同じ）` });
    seen.set(idText, i);
    const kindText = tagOf(l.kind) ? null : KIND_MAP[String(l.kind).normalize('NFKC').trim()];
    if (!tagOf(l.kind) && !kindText) ctx.issues.push({ path: `${p}.kind`, message: `借入の種類が未知です: ${String(l.kind)}` });
    const cFrom = cellDate(l.contractFrom, ctx, `${p}.contractFrom`);
    const cTo = cellDate(l.contractTo, ctx, `${p}.contractTo`);
    items.push({
      itemId: idText,
      lenderName: name,
      kind: kindText ?? (tagOf(l.kind) as Json),
      bookBalance: cellYen(l.balance, ctx, `${p}.balance`),
      repaidInPeriod: cellBool(l.repaid, ctx, `${p}.repaid`),
      relatedParty: cellBool(l.relatedParty, ctx, `${p}.relatedParty`),
      lenderMatch: nameTag ? (nameTag as Json) : (matchLender(name, nc.master) as Json),
      evidences: (l.evidences ?? []).map((e, k) => {
        const kt = tagOf(e.kind) ? null : EVIDENCE_KINDS[String(e.kind).normalize('NFKC').trim()];
        if (!tagOf(e.kind) && !kt) ctx.issues.push({ path: `${p}.evidences[${k}].kind`, message: `証拠の種類が未知です: ${String(e.kind)}` });
        const out: Record<string, Json> = {
          refId: cellText(e.refId), kind: kt ?? (tagOf(e.kind) as Json), hash: cellText(e.hash),
        };
        if (e.balanceDate !== undefined) out.balanceDate = cellDate(e.balanceDate, ctx, `${p}.evidences[${k}].balanceDate`);
        if (e.balance !== undefined) out.statedBalance = cellYen(e.balance, ctx, `${p}.evidences[${k}].balance`);
        if (e.version !== undefined) out.version = cellText(e.version);
        return out;
      }),
      contract: { validFrom: cFrom, validTo: cTo },
      reconciliations: (l.reconciliations ?? []).map((r, k) => ({ amount: cellYen(r.amount, ctx, `${p}.reconciliations[${k}].amount`), note: cellText(r.note) })),
      review: {
        tasks: (l.reviewTasks ?? []).map((t, k) => {
          const due = cellDate(t.dueDate, ctx, `${p}.reviewTasks[${k}].dueDate`);
          const status = cellText(t.status);
          return {
            taskId: cellText(t.taskId), status,
            qualified: cellBool(t.qualified, ctx, `${p}.reviewTasks[${k}].qualified`),
            // 期限超過は「基準日（asOf）との比較」をここで確定して入力にする。承認済みなら期限超過ではない
            overdue: status === 'approved' ? false : typeof due === 'string' ? due < asOf : due,
          };
        }),
      },
      exclusions: (() => {
        // 同じ規則IDの適用除外が複数あると、入力の並び順で結果が変わってしまう。重複は issue にし、正規形が小さい方を残して並び順に依存させない
        const byRule = new Map<string, Json>();
        (l.exclusions ?? []).forEach((x, k) => {
          const ruleId = String(x.ruleId ?? '*');
          const entry: Json = { approval: { status: cellText(x.status), approvedBy: cellText(x.approvedBy), approvalRef: cellText(x.approvalRef) } };
          const prev = byRule.get(ruleId);
          if (prev !== undefined) {
            ctx.issues.push({ path: `${p}.exclusions[${k}].ruleId`, message: `対象外の規則ID ${ruleId} が重複しています` });
            if (canonicalize(entry) >= canonicalize(prev)) return;
          }
          byRule.set(ruleId, entry);
        });
        return Object.fromEntries(byRule);
      })(),
    });
  });

  const input: CaseInput = {
    schemaVersion: 0,
    caseId: String(raw.caseId ?? '').trim(),
    case: {
      periodStart: cellDate(raw.periodStart, ctx, 'periodStart'),
      periodEnd: cellDate(raw.periodEnd, ctx, 'periodEnd'),
      materialityClass: cellText(raw.materialityClass),
      glTotal: cellYen(raw.glTotal, ctx, 'glTotal'),
      asOf, // 期限超過の判定に使った基準日（再現性のため入力として残す）
    },
    items,
    ref: { procedureSets: nc.procedureSets.sets as Json, procedureSetsVersion: nc.procedureSets.version, lenderMasterVersion: nc.master.version, lenderMasterHash: hashOf(nc.master) },
  };
  if (input.caseId === '') ctx.issues.push({ path: 'caseId', message: '案件IDが必要です' });
  return { input: canonicalOrder(input), issues: ctx.issues };
}

const byKey = <T>(key: (x: T) => string) => (a: T, b: T) => { const x = key(a); const y = key(b); return x < y ? -1 : x > y ? 1 : 0; };
/**
 * 集合として意味を持つ配列を整列する。同じ内容は同じバイト列（＝同じハッシュ）になり、
 * 判定の「読んだ入力」の記録も入力の並び順に左右されない。
 */
export function canonicalOrder(input: CaseInput): CaseInput {
  const sorted = <T>(xs: T[], key: (x: T) => string) => [...xs].sort(byKey(key));
  const k = (v: unknown) => canonicalize(v);
  return {
    ...input,
    items: sorted(input.items, (i) => i.itemId).map((i) => {
      const o: Record<string, Json> = { ...i } as Record<string, Json>;
      if (Array.isArray(o.evidences)) o.evidences = sorted(o.evidences as Json[], (e) => (isObj(e) && typeof e.refId === 'string' ? e.refId : k(e)));
      if (Array.isArray(o.reconciliations)) o.reconciliations = sorted(o.reconciliations as Json[], k);
      if (isObj(o.review) && Array.isArray(o.review.tasks)) o.review = { ...o.review, tasks: sorted(o.review.tasks, (t) => (isObj(t) && typeof t.taskId === 'string' ? t.taskId : k(t))) };
      return o as CaseInput['items'][number];
    }),
  };
}
const isObj = (x: unknown): x is Record<string, Json> => typeof x === 'object' && x !== null && !Array.isArray(x) && !isTag(x);
