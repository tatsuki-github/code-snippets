import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, toJstDate } from './lib/jpHolidays';
import { score as cvss, type Severity } from './lib/cvss';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'open' | 'in_progress' | 'fixed' | 'accepted' | 'false_positive';
type Ev = 'start' | 'fix' | 'accept' | 'dismiss' | 'reopen';
const flow = defineMachine<Status, Ev, undefined>({
  initial: 'open', final: ['false_positive'],
  transitions: [
    { from: 'open', event: 'start', to: 'in_progress' },
    { from: ['open', 'in_progress'], event: 'fix', to: 'fixed' },
    { from: ['open', 'in_progress'], event: 'accept', to: 'accepted' },
    { from: ['open', 'in_progress'], event: 'dismiss', to: 'false_positive' },
    { from: ['fixed', 'accepted'], event: 'reopen', to: 'open' },
  ],
});
/** 深刻度ごとの対応期限(日)。重要度の高い資産は半分(切り上げ) */
export const SLA_DAYS: Record<Severity, number> = { critical: 7, high: 30, medium: 90, low: 180, none: 365 };
const slaDays = (sev: Severity, criticality: number) => (criticality === 3 ? Math.ceil(SLA_DAYS[sev] / 2) : SLA_DAYS[sev]);
const CVE = /^CVE-\d{4}-\d{4,}$/;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const finding = (id: string) => { const r = db.prepare('SELECT f.*, a.criticality FROM findings f JOIN assets a ON a.id = f.asset_id WHERE f.id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '脆弱性が見つかりません'); return r; };
  const log = (id: string, event: string, a: Actor) => db.prepare('INSERT INTO finding_events (finding_id, event, on_date, actor) VALUES (?, ?, ?, ?)').run(id, event, today(), `user:${a.userId}`);
  const move = (r: Row, e: Ev): Status => {
    try { return flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の脆弱性では、この操作はできません`); throw err; }
  };
  /** リスク受容の期限が過ぎたものは、見かけ上は未対応に戻す(保存はしない) */
  const effective = (r: Row, asOf: string): Status => (r.status === 'accepted' && r.accepted_until < asOf ? 'open' : r.status);

  const addAsset = (a: Actor, i: { name: string; owner: string; criticality?: number }) => write(a, () => {
    try { return { id: Number(db.prepare('INSERT INTO assets (name, owner, criticality) VALUES (?, ?, ?)').run(i.name, i.owner, i.criticality ?? 2).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の資産があります'); throw e; }
  });
  /**
   * スキャン結果の取り込み。(資産, CVE) が同じものは 1 件にまとめる(重複しない)。直ったはずのものが再検出されたら再オープン。
   * fullScan なら、今回の結果に無い未対応・対応中のものは「修正済み」にする。
   */
  const importScan = (a: Actor, assetId: number, i: { fullScan?: boolean; items: { cve: string; title: string; vector: string; foundOn?: string }[] }) => write(a, () => {
    const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(assetId) as Row | undefined;
    if (!asset) throw new AppError('not_found', '資産が見つかりません');
    const errors: { index: number; message: string }[] = [];
    const seen = new Set<string>();
    const parsed = i.items.map((it, index) => {
      if (!CVE.test(it.cve)) { errors.push({ index, message: 'CVE の形式が違います' }); return null; }
      if (seen.has(it.cve)) { errors.push({ index, message: `CVE が重複しています: ${it.cve}` }); return null; }
      seen.add(it.cve);
      try { return { ...it, ...cvss(it.vector) }; } catch (e) { errors.push({ index, message: (e as Error).message }); return null; }
    });
    if (errors.length) throw new AppError('invalid', '取り込めない行があります', { errors });
    const out = { created: 0, updated: 0, reopened: 0, autoFixed: 0 };
    for (const p of parsed) {
      const it = p!;
      const found = it.foundOn && it.foundOn <= today() ? it.foundOn : today();
      const cur = db.prepare('SELECT * FROM findings WHERE asset_id = ? AND cve = ?').get(assetId, it.cve) as Row | undefined;
      const due = addDays(found, slaDays(it.severity, asset.criticality));
      if (!cur) {
        const id = randomUUID();
        db.prepare("INSERT INTO findings (id, asset_id, cve, title, vector, score, severity, status, first_found_on, last_seen_on, due_on) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)").run(id, assetId, it.cve, it.title, it.vector, it.score, it.severity, found, today(), due);
        log(id, 'found', a); out.created++;
      } else if (cur.status === 'fixed') {
        db.prepare("UPDATE findings SET status = ?, last_seen_on = ?, due_on = ?, fixed_on = NULL, vector = ?, score = ?, severity = ? WHERE id = ?").run(move(cur, 'reopen'), today(), addDays(today(), slaDays(it.severity, asset.criticality)), it.vector, it.score, it.severity, cur.id);
        log(cur.id, 'reopened', a); out.reopened++;
      } else {
        // 採点が改訂されたら更新する。期限は最初に見つけた日から数え直さない(再計算しても先送りにならない)
        db.prepare('UPDATE findings SET last_seen_on = ?, vector = ?, score = ?, severity = ? WHERE id = ?').run(today(), it.vector, it.score, it.severity, cur.id);
        out.updated++;
      }
    }
    if (i.fullScan) {
      for (const r of db.prepare("SELECT * FROM findings WHERE asset_id = ? AND status IN ('open', 'in_progress')").all(assetId) as Row[]) {
        if (seen.has(r.cve)) continue;
        db.prepare("UPDATE findings SET status = ?, fixed_on = ? WHERE id = ?").run(move(r, 'fix'), today(), r.id);
        log(r.id, 'auto_fixed', a); out.autoFixed++;
      }
    }
    return out;
  });
  const act = (a: Actor, id: string, e: Ev, extra: Record<string, unknown> = {}) => write(a, () => {
    const r = finding(id);
    const next = move(r, e);
    db.prepare('UPDATE findings SET status = ?, fixed_on = ?, accepted_until = ?, note = COALESCE(?, note) WHERE id = ?').run(next, e === 'fix' ? today() : null, (extra.until as string | undefined) ?? null, (extra.note as string | undefined) ?? null, id);
    log(id, e, a);
    return view(finding(id));
  });
  const start = (a: Actor, id: string) => act(a, id, 'start');
  const fix = (a: Actor, id: string) => act(a, id, 'fix');
  const dismiss = (a: Actor, id: string, note: string) => act(a, id, 'dismiss', { note });
  /** リスクの受容。管理者だけ。期限は 1 年以内。期限が過ぎたら未対応に戻って見える。 */
  const accept = (a: Actor, id: string, i: { until: string; reason: string }) => {
    if (a.role !== 'admin') throw new AppError('forbidden', 'リスクの受容は管理者だけができます');
    if (i.until <= today() || i.until > addDays(today(), 365)) throw new AppError('invalid', '受容の期限は明日から 1 年以内にしてください');
    return act(a, id, 'accept', { until: i.until, note: i.reason });
  };
  const view = (r: Row, asOf = today()) => {
    const eff = effective(r, asOf);
    const live = eff === 'open' || eff === 'in_progress';
    return { id: r.id, assetId: r.asset_id, cve: r.cve, title: r.title, score: r.score, severity: r.severity, status: eff, firstFoundOn: r.first_found_on, dueOn: r.due_on, overdueDays: live && asOf > r.due_on ? Math.round((Date.parse(asOf) - Date.parse(r.due_on)) / 86_400_000) : 0, ...(eff !== r.status ? { acceptanceExpired: r.accepted_until } : {}) };
  };
  const list = (o: { asOf?: string; assetId?: number } = {}) => {
    const asOf = o.asOf ?? today();
    const rows = (db.prepare(`SELECT f.*, a.criticality FROM findings f JOIN assets a ON a.id = f.asset_id ${o.assetId ? 'WHERE f.asset_id = ?' : ''} ORDER BY f.id`).all(...(o.assetId ? [o.assetId] : [])) as Row[]).map((r) => view(r, asOf));
    return rows.filter((f) => f.status === 'open' || f.status === 'in_progress').sort((x, y) => y.overdueDays - x.overdueDays || y.score - x.score || (x.cve < y.cve ? -1 : 1));
  };
  const dashboard = (asOf = today()) => {
    const live = list({ asOf });
    const bySeverity: Record<string, { open: number; overdue: number }> = {};
    for (const f of live) { const b = (bySeverity[f.severity] ??= { open: 0, overdue: 0 }); b.open++; if (f.overdueDays > 0) b.overdue++; }
    return { asOf, open: live.length, overdue: live.filter((f) => f.overdueDays > 0).length, bySeverity, top: live.slice(0, 10) };
  };
  const listCsv = (asOf?: string) => stringifyCsv([['CVE', '件名', '深刻度', 'スコア', '状態', '対応期限', '超過日数'], ...list({ asOf }).map((f) => [f.cve, f.title, f.severity, f.score, f.status, f.dueOn, f.overdueDays])], { bom: true, guardFormulas: true });
  return { addAsset, importScan, start, fix, dismiss, accept, list, dashboard, listCsv };
}
