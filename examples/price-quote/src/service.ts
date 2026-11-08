import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { hashOf, sha256Hex } from './lib/canonicalJson';
import { issueNumber } from './lib/documentNumber';
import { diffFeed, type Anomaly, type FeedItem } from './lib/feedDiff';
import { ascii, createRowIssues, pick, readTable, TableImportError, text, yenCell } from './lib/tableImport';
import { parseRules, priceLine, type Rules } from './pricing';

export class QuoteError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict' | 'duplicate_file' | 'blocked' | 'ack_required' | 'stale_feed' | 'expired' | 'price_changed', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'QuoteError';
  }
}
export type Actor = { userId: number; role: 'admin' | 'buyer' | 'appraiser' | 'approver' };
type Row = Record<string, any>;
export const BIG_QUOTE_YEN = 1_000_000; // これ以上の見積の確定には承認者が必要
const VALID_DAYS = 7, STALE_DAYS = 7;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const need = (a: Actor, ...roles: Actor['role'][]) => { if (a.role !== 'admin' && !roles.includes(a.role)) throw new QuoteError('forbidden', 'この操作を行う権限がありません'); };
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const baseHash = () => hashOf((db.prepare('SELECT sku, price FROM products WHERE active = 1 ORDER BY sku').all() as Row[]).map((r) => [r.sku, r.price]));

  // ---- 価格フィードの取り込み ----
  const SKU = ['sku', '商品コード', '品番', '型番'], PRICE = ['price', '価格', '仕入価格', '仕入れ価格', '相場', '買取価格'], NAME = ['name', '商品名', '品名'], CAT = ['category', 'カテゴリ', 'カテゴリー', '分類'];
  const uploadFeed = (a: Actor, i: { supplier: string; fileName: string; bytes: Uint8Array }) => {
    need(a, 'buyer');
    const fileHash = sha256Hex(i.bytes);
    const dup = db.prepare("SELECT id FROM feeds WHERE file_hash = ? AND status <> 'rejected'").get(fileHash) as Row | undefined;
    if (dup) throw new QuoteError('duplicate_file', '同じファイルは取り込み済みです', { feedId: dup.id });
    let table: ReturnType<typeof readTable>;
    try { table = readTable(i.bytes, { maxRows: 20_000 }); } catch (e) { if (e instanceof TableImportError) throw new QuoteError('invalid', e.message); throw e; }
    const issues = createRowIssues();
    const items: FeedItem[] = [], meta = new Map<string, { name: string; category: string }>();
    table.forEach((row, idx) => {
      const line = idx + 2;
      const sku = ascii(pick(row, SKU)).toUpperCase();
      if (!sku) return issues.error(line, '商品コードがありません');
      if (!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(sku)) return issues.error(line, `商品コードの形式が正しくありません: ${sku}`);
      const price = yenCell(pick(row, PRICE));
      const category = text(pick(row, CAT)) || '未分類', name = text(pick(row, NAME)) || sku;
      items.push({ key: sku, price: price ?? null, group: category });
      meta.set(sku, { name, category });
    });
    const previous = new Map((db.prepare('SELECT sku, price FROM products WHERE active = 1').all() as Row[]).map((r) => [r.sku as string, r.price as number]));
    const d = diffFeed(previous, items);
    const added = d.added.map((x) => ({ ...x, ...meta.get(x.key)! }));
    const blocked = d.blocked || issues.hasErrors;
    return write(a, () => {
      const id = randomUUID();
      db.prepare("INSERT INTO feeds (id, supplier, file_name, file_hash, base_hash, status, blocked, diff, anomalies, row_issues, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, 'staged', ?, ?, ?, ?, ?, ?)")
        .run(id, i.supplier, i.fileName, fileHash, baseHash(), blocked ? 1 : 0, JSON.stringify({ added, changed: d.changed, removed: d.removed, unchanged: d.unchanged }), JSON.stringify(d.anomalies), JSON.stringify({ errors: issues.errors(), warnings: issues.warnings() }), a.userId, iso());
      return feedView(id);
    });
  };
  const feedRow = (id: string) => { const f = db.prepare('SELECT * FROM feeds WHERE id = ?').get(id) as Row | undefined; if (!f) throw new QuoteError('not_found', '取り込みが見つかりません'); return f; };
  const feedView = (id: string) => {
    const f = feedRow(id), diff = JSON.parse(f.diff), anomalies = JSON.parse(f.anomalies) as Anomaly[];
    return { id: f.id, supplier: f.supplier, fileName: f.file_name, status: f.status, blocked: !!f.blocked, summary: { added: diff.added.length, changed: diff.changed.length, removed: diff.removed.length, unchanged: diff.unchanged }, diff, anomalies, rowIssues: JSON.parse(f.row_issues), ackReason: f.ack_reason };
  };
  const getFeed = (a: Actor, id: string) => { need(a, 'buyer', 'approver', 'appraiser'); return feedView(id); };
  const approveFeed = (a: Actor, id: string, i: { acknowledge?: boolean; reason?: string }) => {
    need(a, 'approver');
    return write(a, () => {
      const f = feedRow(id);
      if (f.status !== 'staged') throw new QuoteError('conflict', `この取り込みは既に ${f.status} です`);
      if (f.uploaded_by === a.userId) throw new QuoteError('forbidden', '自分が取り込んだ価格は承認できません(職務分掌)');
      if (f.blocked) throw new QuoteError('blocked', 'エラーがあるため反映できません。元のデータを直して取り込み直してください');
      const anomalies = JSON.parse(f.anomalies) as Anomaly[];
      if (anomalies.some((x) => x.severity === 'warning') && !(i.acknowledge && i.reason?.trim())) throw new QuoteError('ack_required', '警告があります。内容を確認したうえで acknowledge と理由を指定してください', anomalies);
      if (f.base_hash !== baseHash()) throw new QuoteError('stale_feed', '取り込み後に価格が更新されているため、この差分は反映できません。却下して取り込み直してください');
      const diff = JSON.parse(f.diff);
      const t = iso();
      const hist = db.prepare('INSERT INTO price_history (sku, price, feed_id, created_at) VALUES (?, ?, ?, ?)');
      for (const x of diff.added) {
        db.prepare('INSERT INTO products (sku, name, category, price, active, price_updated_at) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT (sku) DO UPDATE SET name = excluded.name, category = excluded.category, price = excluded.price, active = 1, price_updated_at = excluded.price_updated_at').run(x.key, x.name, x.category, x.price, t);
        hist.run(x.key, x.price, id, t);
      }
      for (const x of diff.changed) { db.prepare('UPDATE products SET price = ?, price_updated_at = ? WHERE sku = ?').run(x.after, t, x.key); hist.run(x.key, x.after, id, t); }
      for (const x of diff.removed) db.prepare('UPDATE products SET active = 0 WHERE sku = ?').run(x.key);   // 削除ではなく取り扱い停止(過去の見積の参照を残す)
      db.prepare("UPDATE feeds SET status = 'applied', decided_by = ?, decided_at = ?, ack_reason = ? WHERE id = ?").run(a.userId, t, i.acknowledge ? i.reason!.trim() : null, id);
      return feedView(id);
    });
  };
  const rejectFeed = (a: Actor, id: string) => {
    need(a, 'approver');
    return write(a, () => {
      const f = feedRow(id);
      if (f.status !== 'staged') throw new QuoteError('conflict', `この取り込みは既に ${f.status} です`);
      db.prepare("UPDATE feeds SET status = 'rejected', decided_by = ?, decided_at = ? WHERE id = ?").run(a.userId, iso(), id);
      return feedView(id);
    });
  };

  // ---- 商品・ルール ----
  const products = (a: Actor, q: { category?: string; q?: string } = {}) => {
    need(a, 'buyer', 'appraiser', 'approver');
    return (db.prepare("SELECT sku, name, category, price, price_updated_at FROM products WHERE active = 1 AND (? IS NULL OR category = ?) AND (? IS NULL OR name LIKE ? ESCAPE '\\' OR sku LIKE ? ESCAPE '\\') ORDER BY sku LIMIT 500")
      .all(q.category ?? null, q.category ?? null, q.q ?? null, `%${(q.q ?? '').replace(/[\\%_]/g, '\\$&')}%`, `%${(q.q ?? '').replace(/[\\%_]/g, '\\$&')}%`) as Row[]).map((r) => ({ sku: r.sku, name: r.name, category: r.category, price: r.price, updatedAt: r.price_updated_at }));
  };
  const history = (a: Actor, sku: string) => { need(a, 'buyer', 'appraiser', 'approver'); return (db.prepare('SELECT price, feed_id, created_at FROM price_history WHERE sku = ? ORDER BY id').all(sku.toUpperCase()) as Row[]).map((r) => ({ price: r.price, feedId: r.feed_id, at: r.created_at })); };
  const latestRules = (): { version: number; rules: Rules } => { const r = db.prepare('SELECT version, rules FROM rulesets ORDER BY version DESC LIMIT 1').get() as Row; return { version: r.version, rules: JSON.parse(r.rules) }; };
  const addRuleset = (a: Actor, input: unknown) => {
    need(a);
    let rules: Rules;
    try { rules = parseRules(input); } catch (e) { if (e instanceof RangeError) throw new QuoteError('invalid', e.message); throw e; }
    return write(a, () => { const version = latestRules().version + 1; db.prepare('INSERT INTO rulesets (version, rules, created_by, created_at) VALUES (?, ?, ?, ?)').run(version, JSON.stringify(rules), a.userId, iso()); return { version }; });
  };

  // ---- 見積 ----
  type Item = { sku: string; qty: number; condition: string; ageMonths: number };
  const createQuote = (a: Actor, i: { customer: string; tier: string; items: Item[] }) => {
    need(a, 'appraiser');
    const { version, rules } = latestRules();
    const unknown: string[] = [];
    const warnings: { sku: string; kind: 'price_stale'; message: string }[] = [];
    const lines = i.items.map((it) => {
      const p = db.prepare('SELECT * FROM products WHERE sku = ? AND active = 1').get(it.sku.toUpperCase()) as Row | undefined;
      if (!p) { unknown.push(it.sku); return null; }
      const ageDays = (now().getTime() - new Date(p.price_updated_at).getTime()) / 86_400_000;
      if (ageDays > STALE_DAYS) warnings.push({ sku: p.sku, kind: 'price_stale', message: `相場が ${Math.floor(ageDays)} 日更新されていません` });
      try {
        const priced = priceLine(rules, { marketPrice: p.price, condition: it.condition, ageMonths: it.ageMonths, qty: it.qty, tier: i.tier });
        return { sku: p.sku, name: p.name, qty: it.qty, condition: it.condition, ageMonths: it.ageMonths, marketPrice: p.price, ...priced };
      } catch (e) { if (e instanceof RangeError) throw new QuoteError('invalid', e.message); throw e; }
    });
    if (unknown.length) throw new QuoteError('invalid', `取り扱いのない商品があります: ${unknown.join(', ')}`, { unknown });
    const ok = lines as NonNullable<(typeof lines)[number]>[];
    const total = ok.reduce((s, l) => s + l.total, 0);
    return write(a, () => {
      const id = randomUUID();
      const { number } = issueNumber(db, { prefix: 'Q', period: 'month', width: 5 }, now());
      const validUntil = new Date(now().getTime() + VALID_DAYS * 86_400_000).toISOString();
      db.prepare("INSERT INTO quotes (id, number, customer, tier, status, ruleset_version, lines, warnings, total, valid_until, created_by, created_at) VALUES (?, ?, ?, ?, 'issued', ?, ?, ?, ?, ?, ?, ?)")
        .run(id, number, i.customer, i.tier, version, JSON.stringify(ok), JSON.stringify(warnings), total, validUntil, a.userId, iso());
      return getQuoteRaw(id);
    });
  };
  const quoteRow = (id: string) => { const q = db.prepare('SELECT * FROM quotes WHERE id = ?').get(id) as Row | undefined; if (!q) throw new QuoteError('not_found', '見積が見つかりません'); return q; };
  const getQuoteRaw = (id: string) => {
    const q = quoteRow(id);
    return { id: q.id, number: q.number, customer: q.customer, tier: q.tier, status: q.status, rulesetVersion: q.ruleset_version, lines: JSON.parse(q.lines), warnings: JSON.parse(q.warnings), total: q.total, validUntil: q.valid_until, createdBy: q.created_by, acceptedBy: q.accepted_by };
  };
  const getQuote = (a: Actor, id: string) => { need(a, 'appraiser', 'approver', 'buyer'); return getQuoteRaw(id); };
  /** 確定: 期限内で、見積の根拠にした相場が変わっていないときだけ。高額は承認者(作成者本人は不可)。 */
  const acceptQuote = (a: Actor, id: string) => {
    need(a, 'appraiser', 'approver');
    return write(a, () => {
      const q = quoteRow(id);
      if (q.status !== 'issued') throw new QuoteError('conflict', `この見積は既に ${q.status} です`);
      if (q.total >= BIG_QUOTE_YEN) {
        if (a.role !== 'approver' && a.role !== 'admin') throw new QuoteError('forbidden', `${BIG_QUOTE_YEN.toLocaleString('ja-JP')} 円以上の見積は承認者が確定します`);
        if (q.created_by === a.userId) throw new QuoteError('forbidden', '自分が作成した見積は承認できません(職務分掌)');
      }
      if (now().toISOString() > q.valid_until) throw new QuoteError('expired', '見積の有効期限が過ぎています。作り直してください');
      const changed: { sku: string; was: number; now: number | null }[] = [];
      for (const l of JSON.parse(q.lines) as { sku: string; marketPrice: number }[]) {
        const p = db.prepare('SELECT price, active FROM products WHERE sku = ?').get(l.sku) as Row | undefined;
        if (!p || !p.active) changed.push({ sku: l.sku, was: l.marketPrice, now: null });
        else if (p.price !== l.marketPrice) changed.push({ sku: l.sku, was: l.marketPrice, now: p.price });
      }
      if (changed.length) throw new QuoteError('price_changed', '見積の後に相場が変わっています。作り直してください', changed);
      db.prepare("UPDATE quotes SET status = 'accepted', accepted_by = ?, accepted_at = ? WHERE id = ?").run(a.userId, iso(), id);
      return getQuoteRaw(id);
    });
  };
  const cancelQuote = (a: Actor, id: string) => {
    need(a, 'appraiser', 'approver');
    return write(a, () => { const q = quoteRow(id); if (q.status !== 'issued') throw new QuoteError('conflict', `この見積は既に ${q.status} です`); db.prepare("UPDATE quotes SET status = 'cancelled' WHERE id = ?").run(id); return getQuoteRaw(id); });
  };
  return { uploadFeed, getFeed, approveFeed, rejectFeed, products, history, addRuleset, createQuote, getQuote, acceptQuote, cancelQuote };
}
