import type { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { toJstDate } from './lib/jpHolidays';
import { findCombination, reconcile, type Rec } from './lib/reconcile';
import { parseCsvObjects, stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const jstDate = (iso: string) => toJstDate(new Date(iso));

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));

  /** 自社の台帳への記帳。決済 ID は 1 回だけ(二重記帳は 409)。返金は負の金額で持つ。 */
  const record = (a: Actor, i: { chargeId: string; orderId: string; type: 'sale' | 'refund'; amount: number; occurredAt: string }) => write(a, () => {
    const t = Date.parse(i.occurredAt);
    if (Number.isNaN(t)) throw new AppError('invalid', '日時が不正です');
    try {
      db.prepare('INSERT INTO ledger (id, charge_id, order_id, type, amount, occurred_at, date_jst) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(randomUUID(), i.chargeId, i.orderId, i.type, i.type === 'refund' ? -Math.abs(i.amount) : Math.abs(i.amount), new Date(t).toISOString(), jstDate(i.occurredAt));
    } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', 'この決済 ID はすでに記帳済みです'); throw e; }
    return { chargeId: i.chargeId };
  });

  /** 決済会社の精算ファイル(CSV: charge_id,order_id,type,amount,fee,time)の取り込み。同じ内容のファイルは 2 回取り込まない。誤りが 1 行でもあれば全体を取り込まない。 */
  const importFile = (a: Actor, i: { fileName: string; csv: string }) => write(a, () => {
    const hash = createHash('sha256').update(i.csv).digest('hex');
    const prev = db.prepare('SELECT * FROM settlement_files WHERE hash = ?').get(hash) as Row | undefined;
    if (prev) throw new AppError('conflict', 'このファイルは取り込み済みです', { importedAt: prev.imported_at, fileName: prev.name });
    const rows = parseCsvObjects(i.csv);
    const errors: { line: number; message: string }[] = [];
    const parsed = rows.map((r, idx) => {
      const line = idx + 2;
      const amount = Number(r.amount); const fee = Number(r.fee || 0);
      if (!r.charge_id || !r.order_id) { errors.push({ line, message: 'charge_id と order_id が必要です' }); return null; }
      if (r.type !== 'sale' && r.type !== 'refund') { errors.push({ line, message: `type が不正です: ${r.type}` }); return null; }
      if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(fee) || fee < 0) { errors.push({ line, message: '金額は正の整数、手数料は 0 以上の整数にしてください' }); return null; }
      const t = Date.parse(r.time ?? '');
      if (Number.isNaN(t)) { errors.push({ line, message: 'time が不正です' }); return null; }
      return { line, chargeId: r.charge_id, orderId: r.order_id, type: r.type, amount: r.type === 'refund' ? -amount : amount, fee, at: new Date(t).toISOString() };
    });
    if (errors.length) throw new AppError('invalid', '取り込めない行があります', { errors });
    db.prepare('INSERT INTO settlement_files (hash, name, rows, imported_at) VALUES (?, ?, ?, ?)').run(hash, i.fileName, parsed.length, now().toISOString());
    for (const p of parsed) db.prepare('INSERT INTO settlements (id, file_hash, line_no, charge_id, order_id, type, amount, fee, occurred_at, date_jst) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), hash, p!.line, p!.chargeId, p!.orderId, p!.type, p!.amount, p!.fee, p!.at, jstDate(p!.at));
    return { rows: parsed.length };
  });

  /** 突合。期間(日本時間の暦の日付)の台帳と精算を、決済 ID で照合する。注文番号ごとの件数の食い違いは二重請求の疑い。 */
  const run = (a: Actor, i: { from: string; to: string }) => write(a, () => {
    if (i.from > i.to) throw new AppError('invalid', '期間の始まりが終わりより後です');
    const ours = (db.prepare('SELECT * FROM ledger WHERE date_jst BETWEEN ? AND ?').all(i.from, i.to) as Row[]).map((r): Rec => ({ id: r.id, key: r.charge_id, amount: r.amount, date: r.date_jst, group: r.order_id }));
    const theirs = (db.prepare('SELECT * FROM settlements WHERE date_jst BETWEEN ? AND ?').all(i.from, i.to) as Row[]).map((r): Rec => ({ id: r.id, key: r.charge_id, amount: r.amount, date: r.date_jst, group: r.order_id }));
    const r = reconcile(ours, theirs);
    const id = randomUUID();
    const item = (kind: string, o: Rec | null, t: Rec | null, diff: number | null, detail?: unknown) =>
      db.prepare('INSERT INTO recon_items (recon_id, kind, ours, theirs, diff, detail) VALUES (?, ?, ?, ?, ?, ?)').run(id, kind, o?.id ?? null, t?.id ?? null, diff, detail ? JSON.stringify(detail) : null);
    const summary = { matched: r.matched.length, mismatched: r.mismatched.length, missingInSettlement: r.onlyOurs.length, missingInLedger: r.onlyTheirs.length, duplicates: r.duplicates.length, suspectedDoubleCharge: r.groupMismatches.length, totals: r.totals };
    db.prepare('INSERT INTO reconciliations (id, from_on, to_on, created_at, summary) VALUES (?, ?, ?, ?, ?)').run(id, i.from, i.to, now().toISOString(), JSON.stringify(summary));
    for (const p of r.mismatched) item('amount_mismatch', p.ours, p.theirs, p.diff);
    for (const x of r.onlyOurs) item('missing_in_settlement', x, null, null);
    for (const x of r.onlyTheirs) item('missing_in_ledger', null, x, null);
    for (const d of r.duplicates) item('duplicate_key', null, null, null, { side: d.side, key: d.key, ids: d.records.map((x) => x.id) });
    for (const g of r.groupMismatches) item('order_count_mismatch', null, null, g.theirsAmount - g.oursAmount, g);
    return { id, summary, unresolved: (db.prepare('SELECT COUNT(*) AS n FROM recon_items WHERE recon_id = ?').get(id) as Row).n as number };
  });
  const items = (reconId: string) => (db.prepare('SELECT * FROM recon_items WHERE recon_id = ? ORDER BY id').all(reconId) as Row[]).map((r) => ({ id: r.id, kind: r.kind, diff: r.diff, detail: r.detail ? JSON.parse(r.detail) : null, resolved: r.resolved_at !== null, note: r.resolved_note }));
  const get = (id: string) => {
    const r = db.prepare('SELECT * FROM reconciliations WHERE id = ?').get(id) as Row | undefined;
    if (!r) throw new AppError('not_found', '突合が見つかりません');
    const its = items(id);
    return { id, from: r.from_on, to: r.to_on, summary: JSON.parse(r.summary), items: its, clean: its.every((x) => x.resolved) };
  };
  const resolve = (a: Actor, itemId: number, note: string) => write(a, () => {
    const r = db.prepare('SELECT * FROM recon_items WHERE id = ?').get(itemId) as Row | undefined;
    if (!r) throw new AppError('not_found', '差異が見つかりません');
    if (r.resolved_at) throw new AppError('conflict', 'すでに対応済みです');
    db.prepare('UPDATE recon_items SET resolved_at = ?, resolved_note = ? WHERE id = ?').run(now().toISOString(), note, itemId);
    return { id: itemId };
  });
  const csv = (id: string) => stringifyCsv([['種類', '差額', '対応済み', 'メモ'], ...get(id).items.map((x) => [x.kind, x.diff ?? '', x.resolved ? '済' : '', x.note ?? ''])], { bom: true, guardFormulas: true });

  /** 振込の消込。決済会社からの入金額(手数料を引いた額)になる、未入金の精算の組み合わせを探す。複数あれば 409 で候補を返し、人が settlementIds で選ぶ。 */
  const payout = (a: Actor, i: { amount: number; paidOn: string; settlementIds?: string[] }) => write(a, () => {
    const open = (db.prepare("SELECT id, amount, fee FROM settlements WHERE payout_id IS NULL AND type = 'sale' ORDER BY id").all() as Row[]).map((r) => ({ id: r.id as string, amount: (r.amount as number) - (r.fee as number) }));
    let chosen: string[];
    if (i.settlementIds) {
      const set = new Set(i.settlementIds);
      const hit = open.filter((x) => set.has(x.id));
      if (hit.length !== set.size) throw new AppError('invalid', '未入金でない精算が含まれています');
      if (hit.reduce((s, x) => s + x.amount, 0) !== i.amount) throw new AppError('invalid', '選んだ精算の純額の合計が入金額と一致しません');
      chosen = hit.map((x) => x.id);
    } else {
      const r = findCombination(i.amount, open);
      if (r.combos.length === 0) throw new AppError('invalid', '入金額になる精算の組み合わせが見つかりません');
      if (r.ambiguous) throw new AppError('conflict', '組み合わせが複数あります。選んでください', { candidates: r.combos });
      chosen = r.combos[0]!;
    }
    const id = randomUUID();
    db.prepare('INSERT INTO payouts (id, amount, paid_on, created_at) VALUES (?, ?, ?, ?)').run(id, i.amount, i.paidOn, now().toISOString());
    for (const sid of chosen) db.prepare('UPDATE settlements SET payout_id = ? WHERE id = ?').run(id, sid);
    return { id, settlements: chosen.length };
  });
  return { record, importFile, run, get, resolve, csv, payout };
}
