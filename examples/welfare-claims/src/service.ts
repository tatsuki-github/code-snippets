import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { toJstDate } from './lib/jpHolidays';
import { blindIndex, createFieldCipher, maskTail } from './lib/fieldCrypto';
import { CAP_BY_CATEGORY, copayment, manageCap, serviceCost, type Category } from './lib/copayCap';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'staff' };
type Row = Record<string, any>;
export const normalizeNo = (s: string) => s.normalize('NFKC').replace(/[\s-]/g, '');
const monthOf = (d: string) => d.slice(0, 7);

export function createService(db: DatabaseSync, o: { now?: () => Date; piiKey: string }) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const cipher = createFieldCipher([{ id: 'k1', key: o.piiKey }], 'k1');
  const idx = (no: string) => blindIndex(o.piiKey, normalizeNo(no));
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const client = (id: number) => { const r = db.prepare('SELECT * FROM clients WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '利用者が見つかりません'); return r; };
  const closed = (ym: string) => db.prepare('SELECT 1 FROM claims WHERE ym = ?').get(ym) !== undefined;
  const unitPrice = () => (db.prepare('SELECT unit_price FROM settings WHERE id = 1').get() as Row).unit_price as number;
  const recipient = (r: Row, reveal: boolean) => { const plain = cipher.decrypt(r.recipient_enc, `clients:no:${r.id}`); return reveal ? plain : maskTail(plain, 3); };

  const setUnitPrice = (a: Actor, price: number) => write(a, () => {
    adminOnly(a);
    try { serviceCost(1, price); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', '単価は 1〜100 円で小数 2 桁までです'); throw e; }
    db.prepare('UPDATE settings SET unit_price = ? WHERE id = 1').run(price);
    return { unitPrice: price };
  });
  const addCode = (a: Actor, i: { code: string; name: string; units: number }) => write(a, () => {
    adminOnly(a);
    try { db.prepare('INSERT INTO service_codes (code, name, units) VALUES (?, ?, ?)').run(i.code, i.name, i.units); } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じコードがあります'); throw e; }
    return { code: i.code };
  });
  /** 利用者の登録。受給者証番号は暗号化して保存し、同じ番号の二重登録は索引値で 409 */
  const addClient = (a: Actor, i: { name: string; recipientNo: string; category: Category; grantedDays: number }) => write(a, () => {
    adminOnly(a);
    const no = normalizeNo(i.recipientNo);
    if (!/^\d{10}$/.test(no)) throw new AppError('invalid', '受給者証番号は 10 桁の数字です');
    if (db.prepare('SELECT 1 FROM clients WHERE recipient_idx = ?').get(idx(no))) throw new AppError('conflict', '同じ受給者証番号がすでに登録されています');
    const id = Number(db.prepare("INSERT INTO clients (name, recipient_enc, recipient_idx, category, granted_days, created_at) VALUES (?, 'pending', ?, ?, ?, ?)").run(i.name, idx(no), i.category, i.grantedDays, now().toISOString()).lastInsertRowid);
    db.prepare('UPDATE clients SET recipient_enc = ? WHERE id = ?').run(cipher.encrypt(no, `clients:no:${id}`), id);
    return { id };
  });
  const getClient = (a: Actor, id: number, reveal = false) => {
    if (reveal) adminOnly(a);
    const r = client(id);
    return { id: r.id, name: r.name, recipientNo: recipient(r, reveal), category: r.category, grantedDays: r.granted_days };
  };

  /** 提供実績。同じ日は上書き。未来の日付・締めた月・支給量(月の日数)の超過は受け付けない */
  const record = (a: Actor, clientId: number, i: { date: string; code: string }) => write(a, () => {
    client(clientId);
    if (i.date > today()) throw new AppError('invalid', '日付が未来です');
    const ym = monthOf(i.date);
    if (closed(ym)) throw new AppError('conflict', `${ym} は請求を締めたため変更できません`);
    const code = db.prepare('SELECT * FROM service_codes WHERE code = ?').get(i.code) as Row | undefined;
    if (!code) throw new AppError('invalid', 'サービスコードが見つかりません');
    const same = db.prepare('SELECT 1 FROM records WHERE client_id = ? AND date = ?').get(clientId, i.date);
    const days = (db.prepare('SELECT COUNT(*) AS n FROM records WHERE client_id = ? AND date LIKE ?').get(clientId, `${ym}-%`) as Row).n as number;
    const granted = client(clientId).granted_days as number;
    if (!same && days + 1 > granted) throw new AppError('invalid', `月の支給量(${granted} 日)を超えます`);
    db.prepare('INSERT INTO records (client_id, date, code, units) VALUES (?, ?, ?, ?) ON CONFLICT (client_id, date) DO UPDATE SET code = excluded.code, units = excluded.units').run(clientId, i.date, i.code, code.units);
    return { date: i.date, replaced: !!same, daysInMonth: same ? days : days + 1 };
  });
  /** 他の事業所の利用者負担の報告(この事業所が上限額管理事業所のとき) */
  const reportOtherCopay = (a: Actor, clientId: number, i: { ym: string; office: string; copay: number }) => write(a, () => {
    client(clientId);
    if (closed(i.ym)) throw new AppError('conflict', `${i.ym} は請求を締めたため変更できません`);
    db.prepare('INSERT INTO other_copays (client_id, ym, office, copay) VALUES (?, ?, ?, ?) ON CONFLICT (client_id, ym, office) DO UPDATE SET copay = excluded.copay').run(clientId, i.ym, i.office, i.copay);
    return { ok: true };
  });

  const OWN = 'この事業所';
  const compute = (ym: string, price: number) => {
    const rows = (db.prepare('SELECT c.*, COALESCE(SUM(r.units), 0) AS units, COUNT(r.date) AS days FROM clients c LEFT JOIN records r ON r.client_id = c.id AND r.date LIKE ? GROUP BY c.id ORDER BY c.id').all(`${ym}-%`) as Row[]);
    const clients = rows.filter((r) => r.days > 0).map((r) => {
      const cost = serviceCost(r.units, price);
      const cap = CAP_BY_CATEGORY[r.category as Category];
      const own = copayment(cost, { cap });
      const others = db.prepare('SELECT office, copay FROM other_copays WHERE client_id = ? AND ym = ? ORDER BY office').all(r.id, ym) as Row[];
      // 他の事業所の報告があるときは上限額管理: この事業所を先頭に、上限の残りまで
      const managed = others.length === 0 ? null : manageCap([{ office: OWN, copay: own.copay }, ...others.map((x) => ({ office: x.office as string, copay: x.copay as number }))], cap);
      const copay = managed ? managed.results[0]!.after : own.copay;
      return { clientId: r.id, name: r.name, category: r.category, days: r.days, units: r.units, cost, cap, copay, benefit: cost - copay, ...(managed ? { capManagement: managed.results } : {}), _no: r };
    });
    const sum = (f: (c: (typeof clients)[number]) => number) => clients.reduce((s, c) => s + f(c), 0);
    return { ym, unitPrice: price, clients, totals: { cost: sum((c) => c.cost), copay: sum((c) => c.copay), benefit: sum((c) => c.benefit) } };
  };
  const strip = (c: ReturnType<typeof compute>) => ({ ...c, clients: c.clients.map(({ _no, ...x }) => { void _no; return x; }) });
  const claim = (ym: string) => {
    const snap = db.prepare('SELECT snapshot, closed_at FROM claims WHERE ym = ?').get(ym) as Row | undefined;
    if (snap) return { ...JSON.parse(snap.snapshot), closedAt: snap.closed_at };
    return strip(compute(ym, unitPrice()));
  };
  /** 請求を締める: その月の実績と単価を固定し、以後の変更を拒否する */
  const closeClaim = (a: Actor, ym: string) => write(a, () => {
    adminOnly(a);
    if (ym >= monthOf(today())) throw new AppError('invalid', '当月以降は締められません');
    if (closed(ym)) throw new AppError('conflict', 'すでに締めています');
    const c = strip(compute(ym, unitPrice()));
    if (c.clients.length === 0) throw new AppError('invalid', '実績がありません');
    db.prepare('INSERT INTO claims (ym, unit_price, closed_at, snapshot) VALUES (?, ?, ?, ?)').run(ym, c.unitPrice, now().toISOString(), JSON.stringify(c));
    return c;
  });
  /** 国保連向けの請求 CSV(受給者証番号を含むため管理者のみ) */
  const claimCsv = (a: Actor, ym: string) => {
    adminOnly(a);
    const c = compute(ym, (db.prepare('SELECT unit_price FROM claims WHERE ym = ?').get(ym) as Row | undefined)?.unit_price ?? unitPrice());
    return stringifyCsv([['受給者証番号', '氏名', '提供日数', '単位数', '総費用額', '利用者負担額', '給付費'], ...c.clients.map((x) => [recipient(x._no, true), x.name, x.days, x.units, x.cost, x.copay, x.benefit])], { bom: true, guardFormulas: true });
  };
  return { setUnitPrice, addCode, addClient, getClient, record, reportOtherCopay, claim, closeClaim, claimCsv };
}
