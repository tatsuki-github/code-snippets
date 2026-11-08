import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { hashOf } from './lib/canonicalJson';
import { issueNumber } from './lib/documentNumber';
import { isDate, versionAt, type Timeline, type Version } from './lib/effectiveDated';
import { computeInsurance, computeInvoice, computeSubscription, parseValue, type Computation, type InsuranceInput, type InvoiceInput, type Kind, type SubscriptionInput, type Timelines } from './rules';

export class TaxError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict' | 'stale_impact' | 'retroactive', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'TaxError';
  }
}
export type Actor = { userId: number; role: 'admin' | 'accountant' | 'approver' };
export type CalcType = 'invoice' | 'subscription' | 'insurance';
type Row = Record<string, any>;
const KIND_OF: Record<CalcType, Kind> = { invoice: 'consumption', subscription: 'consumption', insurance: 'insurance' };

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => new Date(now().getTime() + 9 * 3600_000).toISOString().slice(0, 10); // 日付は JST
  const need = (a: Actor, ...roles: Actor['role'][]) => { if (a.role !== 'admin' && !roles.includes(a.role)) throw new TaxError('forbidden', 'この操作を行う権限がありません'); };
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const guard = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new TaxError('invalid', e.message); throw e; } };

  const load = <K extends Kind>(kind: K): Timeline<any> =>
    (db.prepare('SELECT valid_from, value, source FROM params WHERE kind = ? ORDER BY valid_from').all(kind) as Row[]).map((r) => ({ validFrom: r.valid_from, value: JSON.parse(r.value), source: r.source }));
  const timelines = (extra?: { kind: Kind; version: Version<any> }): Timelines => {
    const t = { consumption: load('consumption'), insurance: load('insurance') } as Timelines;
    if (extra) (t as any)[extra.kind] = [...(t as any)[extra.kind], extra.version].sort((x: Version<any>, y: Version<any>) => (x.validFrom < y.validFrom ? -1 : 1));
    return t;
  };
  const compute = (type: CalcType, input: any, tl: Timelines): Computation => guard(() => (type === 'invoice' ? computeInvoice(tl, input as InvoiceInput) : type === 'subscription' ? computeSubscription(tl, input as SubscriptionInput) : computeInsurance(tl, input as InsuranceInput)));

  // ---- 計算 ----
  const calc = (a: Actor, tenant: string, type: CalcType, input: InvoiceInput | SubscriptionInput | InsuranceInput) => {
    need(a, 'accountant');
    for (const d of type === 'invoice' ? [(input as InvoiceInput).supplyDate] : type === 'subscription' ? [(input as SubscriptionInput).from, (input as SubscriptionInput).to] : [`${(input as InsuranceInput).month}-01`]) if (!isDate(d)) throw new TaxError('invalid', `日付が正しくありません: ${d}`);
    const c = compute(type, input, timelines());
    return write(a, () => {
      const id = randomUUID();
      const { number } = issueNumber(db, { prefix: 'CALC', period: 'month', width: 5 }, now());
      db.prepare('INSERT INTO calcs (id, number, tenant, type, basis_from, basis_to, input, result, result_hash, params_used, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, number, tenant, type, c.from, c.to, JSON.stringify(input), JSON.stringify(c.result), hashOf(c.result), JSON.stringify(c.used), a.userId, now().toISOString());
      return { id, number, ...c.result, paramsUsed: c.used };
    });
  };
  const getCalc = (a: Actor, id: string) => {
    need(a, 'accountant', 'approver');
    const r = db.prepare('SELECT * FROM calcs WHERE id = ?').get(id) as Row | undefined;
    if (!r) throw new TaxError('not_found', '計算が見つかりません');
    const adj = db.prepare('SELECT proposal_id, before_total, after_total, tax_delta FROM adjustments WHERE calc_id = ? ORDER BY id').all(id) as Row[];
    return { id: r.id, number: r.number, tenant: r.tenant, type: r.type, input: JSON.parse(r.input), result: JSON.parse(r.result), paramsUsed: JSON.parse(r.params_used), createdAt: r.created_at, adjustments: adj.map((x) => ({ proposalId: x.proposal_id, beforeTotal: x.before_total, afterTotal: x.after_total, delta: x.tax_delta })) };
  };
  /** 保存済みの入力を、いまの設定で計算し直した結果が、保存した結果と一致するか(再現性の確認)。 */
  const verify = (a: Actor, id: string) => {
    need(a, 'accountant', 'approver');
    const r = db.prepare('SELECT * FROM calcs WHERE id = ?').get(id) as Row | undefined;
    if (!r) throw new TaxError('not_found', '計算が見つかりません');
    // 計算時点の版だけを使って再計算する(その後に追加された版は使わない)
    const used = JSON.parse(r.params_used) as { kind: Kind; validFrom: string }[];
    const tl = timelines();
    const pinned: Timelines = { consumption: tl.consumption.filter((v) => used.some((u) => u.kind === 'consumption' && u.validFrom === v.validFrom)), insurance: tl.insurance.filter((v) => used.some((u) => u.kind === 'insurance' && u.validFrom === v.validFrom)) };
    const again = compute(r.type, JSON.parse(r.input), pinned);
    return { reproducible: hashOf(again.result) === r.result_hash };
  };

  // ---- 設定(版) ----
  const timeline = (a: Actor, kind: Kind) => { need(a, 'accountant', 'approver'); if (!['consumption', 'insurance'].includes(kind)) throw new TaxError('not_found', '種類が見つかりません'); return load(kind); };
  const at = (a: Actor, kind: Kind, date: string) => {
    const tl = timeline(a, kind);
    if (!isDate(date)) throw new TaxError('invalid', '日付が正しくありません');
    const v = versionAt(tl, date);
    if (!v) throw new TaxError('not_found', `${date} に有効な設定がありません`);
    return v;
  };

  // ---- 改正: 提案 → 影響の確認 → 承認 ----
  const propose = (a: Actor, i: { kind: Kind; validFrom: string; value: unknown; source: string }) => {
    need(a, 'accountant');
    if (!isDate(i.validFrom)) throw new TaxError('invalid', '施行日が正しくありません');
    const value = guard(() => parseValue(i.kind, i.value));
    return write(a, () => {
      if (db.prepare('SELECT 1 FROM params WHERE kind = ? AND valid_from = ?').get(i.kind, i.validFrom)) throw new TaxError('conflict', `施行日 ${i.validFrom} の設定は既にあります`);
      const id = randomUUID();
      db.prepare("INSERT INTO proposals (id, kind, valid_from, value, source, status, proposed_by, created_at) VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)").run(id, i.kind, i.validFrom, JSON.stringify(value), i.source, a.userId, now().toISOString());
      return { id, status: 'draft' as const };
    });
  };
  const proposalRow = (id: string) => { const p = db.prepare('SELECT * FROM proposals WHERE id = ?').get(id) as Row | undefined; if (!p) throw new TaxError('not_found', '提案が見つかりません'); return p; };
  /** 各計算の「いまの扱い」= 最後の調整後の結果(無ければ計算時の結果)。 */
  const baseline = (c: Row) => {
    const adj = db.prepare('SELECT after_result FROM adjustments WHERE calc_id = ? ORDER BY id DESC LIMIT 1').get(c.id) as Row | undefined;
    return JSON.parse(adj ? adj.after_result : c.result) as Record<string, any>;
  };
  /** 提案を適用したと仮定して、既存の計算(未来の取引日・期間を含む)を計算し直し、結果が変わるものを一覧にする。DB は変更しない。 */
  const impactOf = (p: Row) => {
    const tl = timelines({ kind: p.kind, version: { validFrom: p.valid_from, value: JSON.parse(p.value) } });
    const types = (Object.keys(KIND_OF) as CalcType[]).filter((t) => KIND_OF[t] === p.kind);
    const rows = db.prepare(`SELECT * FROM calcs WHERE type IN (${types.map(() => '?').join(',')}) AND basis_to >= ? ORDER BY number`).all(...types, p.valid_from) as Row[];
    const changes: { calcId: string; number: string; tenant: string; type: string; beforeTotal: number; afterTotal: number; delta: number; result: Record<string, any> }[] = [];
    for (const c of rows) {
      const before = baseline(c);
      const after = compute(c.type, JSON.parse(c.input), tl);
      if (hashOf(after.result) === hashOf(before)) continue;
      changes.push({ calcId: c.id, number: c.number, tenant: c.tenant, type: c.type, beforeTotal: before.total, afterTotal: after.total, delta: after.total - before.total, result: after.result });
    }
    const byTenant: Record<string, { count: number; delta: number }> = {};
    for (const c of changes) { const t = (byTenant[c.tenant] ??= { count: 0, delta: 0 }); t.count++; t.delta += c.delta; }
    const impactHash = hashOf({ kind: p.kind, validFrom: p.valid_from, value: JSON.parse(p.value), changes: changes.map((c) => [c.calcId, c.afterTotal]) });
    return { retroactive: p.valid_from <= today(), changes, byTenant, impactHash };
  };
  const impact = (a: Actor, id: string) => {
    need(a, 'accountant', 'approver');
    const { changes, ...rest } = impactOf(proposalRow(id));
    return { ...rest, changes: changes.map(({ result: _r, ...c }) => c) };
  };
  const approve = (a: Actor, id: string, i: { impactHash: string; allowRetroactive?: boolean }) => {
    need(a, 'approver');
    return write(a, () => {
      const p = proposalRow(id);
      if (p.status !== 'draft') throw new TaxError('conflict', `この提案は既に ${p.status} です`);
      if (p.proposed_by === a.userId) throw new TaxError('forbidden', '自分が提案した改正は承認できません(職務分掌)');
      const im = impactOf(p);
      if (im.impactHash !== i.impactHash) throw new TaxError('stale_impact', '影響の内容が確認時から変わっています。もう一度影響を確認してください');
      if (im.retroactive && !i.allowRetroactive) throw new TaxError('retroactive', '施行日が過去(遡及)です。allowRetroactive を指定して承認してください');
      if (db.prepare('SELECT 1 FROM params WHERE kind = ? AND valid_from = ?').get(p.kind, p.valid_from)) throw new TaxError('conflict', `施行日 ${p.valid_from} の設定は既にあります`);
      db.prepare('INSERT INTO params (kind, valid_from, value, source, proposal_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(p.kind, p.valid_from, p.value, p.source, p.id, now().toISOString());
      for (const c of im.changes) db.prepare('INSERT INTO adjustments (calc_id, proposal_id, before_total, after_total, tax_delta, after_result, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(c.calcId, p.id, c.beforeTotal, c.afterTotal, c.delta, JSON.stringify(c.result), now().toISOString());
      db.prepare("UPDATE proposals SET status = 'approved', decided_by = ?, decided_at = ?, impact_hash = ? WHERE id = ?").run(a.userId, now().toISOString(), im.impactHash, p.id);
      return { status: 'approved' as const, adjusted: im.changes.length, retroactive: im.retroactive };
    });
  };
  const reject = (a: Actor, id: string, reason: string) => {
    need(a, 'approver');
    return write(a, () => {
      const p = proposalRow(id);
      if (p.status !== 'draft') throw new TaxError('conflict', `この提案は既に ${p.status} です`);
      db.prepare("UPDATE proposals SET status = 'rejected', decided_by = ?, decided_at = ?, reason = ? WHERE id = ?").run(a.userId, now().toISOString(), reason, id);
      return { status: 'rejected' as const };
    });
  };
  const adjustments = (a: Actor, proposalId: string) => {
    need(a, 'accountant', 'approver');
    proposalRow(proposalId);
    return (db.prepare('SELECT c.number, c.tenant, c.type, j.before_total, j.after_total, j.tax_delta FROM adjustments j JOIN calcs c ON c.id = j.calc_id WHERE j.proposal_id = ? ORDER BY c.number').all(proposalId) as Row[])
      .map((r) => ({ number: r.number, tenant: r.tenant, type: r.type, beforeTotal: r.before_total, afterTotal: r.after_total, delta: r.tax_delta }));
  };
  return { calc, getCalc, verify, timeline, at, propose, impact, approve, reject, adjustments, today };
}
