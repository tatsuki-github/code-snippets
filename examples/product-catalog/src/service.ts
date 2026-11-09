import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { completeness, diffFields, liveVersion, timeline, validateSchedule, type Version } from './lib/contentVersions';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'draft' | 'submitted' | 'approved';
const flow = defineMachine<Status, 'submit' | 'approve' | 'reject', undefined>({
  initial: 'draft', final: ['approved'],
  transitions: [{ from: 'draft', event: 'submit', to: 'submitted' }, { from: 'submitted', event: 'approve', to: 'approved' }, { from: 'submitted', event: 'reject', to: 'draft' }],
});
/** 提出に必要な項目(BtoB の商品情報) */
export const REQUIRED = ['name', 'jan', 'price', 'spec', 'description'];

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const product = (id: string) => { const r = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '商品が見つかりません'); return r; };
  const rows = (productId: string) => db.prepare('SELECT * FROM product_versions WHERE product_id = ? ORDER BY number').all(productId) as Row[];
  const toVersion = (r: Row): Version => ({ id: r.id, number: r.number, status: r.status, publishAt: r.publish_at, unpublishAt: r.unpublish_at });
  const version = (productId: string, number: number) => { const r = db.prepare('SELECT * FROM product_versions WHERE product_id = ? AND number = ?').get(productId, number) as Row | undefined; if (!r) throw new AppError('not_found', '版が見つかりません'); return r; };
  const move = (r: Row, e: 'submit' | 'approve' | 'reject'): Status => {
    try { return flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の版では、この操作はできません`); throw err; }
  };
  const view = (r: Row) => ({ number: r.number, status: r.status, fields: JSON.parse(r.fields), publishAt: r.publish_at, unpublishAt: r.unpublish_at, authorId: r.author_id, approverId: r.approver_id });

  const create = (a: Actor, i: { sku: string; fields: Record<string, unknown> }) => write(a, () => {
    const id = randomUUID();
    try { db.prepare('INSERT INTO products (id, sku, created_at) VALUES (?, ?, ?)').run(id, i.sku, now().toISOString()); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ商品コードがあります'); throw e; }
    db.prepare("INSERT INTO product_versions (id, product_id, number, status, fields, author_id, created_at) VALUES (?, ?, 1, 'draft', ?, ?, ?)").run(randomUUID(), id, JSON.stringify(i.fields), a.userId, now().toISOString());
    return { id, version: 1 };
  });
  /** 新しい版を作る(最後に承認された版の内容をコピー)。編集中の版(下書き・提出中)が残っていれば 409。 */
  const newVersion = (a: Actor, productId: string) => write(a, () => {
    product(productId);
    const vs = rows(productId);
    if (vs.some((v) => v.status !== 'approved')) throw new AppError('conflict', '編集中の版があります');
    const last = vs[vs.length - 1]!;
    db.prepare("INSERT INTO product_versions (id, product_id, number, status, fields, author_id, created_at) VALUES (?, ?, ?, 'draft', ?, ?, ?)").run(randomUUID(), productId, last.number + 1, last.fields, a.userId, now().toISOString());
    return { version: last.number + 1 };
  });
  const edit = (a: Actor, productId: string, number: number, fields: Record<string, unknown>) => write(a, () => {
    const v = version(productId, number);
    if (v.status !== 'draft') throw new AppError('conflict', '下書きの版だけ編集できます');
    db.prepare('UPDATE product_versions SET fields = ? WHERE id = ?').run(JSON.stringify(fields), v.id);
    return view(version(productId, number));
  });
  const submit = (a: Actor, productId: string, number: number) => write(a, () => {
    const v = version(productId, number);
    const c = completeness(JSON.parse(v.fields), REQUIRED);
    if (c.missing.length) throw new AppError('invalid', '必須項目が未入力です', c);
    db.prepare('UPDATE product_versions SET status = ? WHERE id = ?').run(move(v, 'submit'), v.id);
    return view(version(productId, number));
  });
  const reject = (a: Actor, productId: string, number: number) => write(a, () => {
    if (a.role !== 'admin') throw new AppError('forbidden', '差し戻しは承認者だけができます');
    const v = version(productId, number);
    db.prepare('UPDATE product_versions SET status = ? WHERE id = ?').run(move(v, 'reject'), v.id);
    return view(version(productId, number));
  });
  /** 承認と公開予約。承認者(管理者)で、版の作成者とは別の人。公開日時は未来。予約が矛盾する(同じ公開日時・非公開が先)なら承認しない。 */
  const approve = (a: Actor, productId: string, number: number, i: { publishAt: string; unpublishAt?: string }) => write(a, () => {
    if (a.role !== 'admin') throw new AppError('forbidden', '承認は承認者だけができます');
    const v = version(productId, number);
    if (v.author_id === a.userId) throw new AppError('forbidden', '自分が作った版は承認できません');
    if (Date.parse(i.publishAt) < now().getTime()) throw new AppError('invalid', '公開日時が過去です');
    const next = move(v, 'approve');
    const vs = rows(productId).map((r) => (r.id === v.id ? { ...toVersion(r), status: next, publishAt: i.publishAt, unpublishAt: i.unpublishAt ?? null } : toVersion(r)));
    const issues = validateSchedule(vs).filter((x) => x.code === 'same_publish_time' || x.code === 'unpublish_before_publish');
    if (issues.length) throw new AppError('invalid', '公開の予約が矛盾します', { issues });
    db.prepare('UPDATE product_versions SET status = ?, approver_id = ?, publish_at = ?, unpublish_at = ? WHERE id = ?').run(next, a.userId, i.publishAt, i.unpublishAt ?? null, v.id);
    return { ...view(version(productId, number)), warnings: validateSchedule(vs).filter((x) => x.code === 'gap_after_unpublish').map((x) => x.message) };
  });
  /** 公開中の版を、指定の日時(既定は今)で非公開にする。承認者だけ。 */
  const unpublish = (a: Actor, productId: string, at?: string) => write(a, () => {
    if (a.role !== 'admin') throw new AppError('forbidden', '非公開は承認者だけができます');
    const when = at ?? now().toISOString();
    const live = liveVersion(rows(productId).map(toVersion), now().toISOString());
    if (!live) throw new AppError('conflict', '公開中の版がありません');
    if (Date.parse(when) < now().getTime() - 1000) throw new AppError('invalid', '非公開の日時が過去です');
    db.prepare('UPDATE product_versions SET unpublish_at = ? WHERE id = ?').run(when, live.id);
    return { versionId: live.id, unpublishAt: when };
  });
  const atOf = (at?: string) => { const x = at ?? now().toISOString(); if (Number.isNaN(Date.parse(x)) || !/(Z|[+-]\d{2}:?\d{2})$/.test(x)) throw new AppError('invalid', 'at は ISO 8601(タイムゾーン付き)で指定してください'); return x; };
  const live = (productId: string, at?: string) => {
    const p = product(productId);
    const v = liveVersion(rows(productId).map(toVersion), atOf(at));
    if (!v) throw new AppError('not_found', 'この時点で公開されている版がありません');
    return { sku: p.sku, ...view(version(productId, v.number)) };
  };
  const timelineOf = (productId: string) => { product(productId); return { timeline: timeline(rows(productId).map(toVersion)), issues: validateSchedule(rows(productId).map(toVersion), now().toISOString()) }; };
  const diff = (productId: string, from: number, to: number) => diffFields(JSON.parse(version(productId, from).fields), JSON.parse(version(productId, to).fields));
  const catalog = (at?: string) => {
    const when = atOf(at);
    return (db.prepare('SELECT * FROM products ORDER BY sku').all() as Row[]).flatMap((p) => {
      const v = liveVersion(rows(p.id).map(toVersion), when);
      return v ? [{ productId: p.id, sku: p.sku, version: v.number, fields: JSON.parse(version(p.id, v.number).fields) }] : [];
    });
  };
  const catalogCsv = (at?: string) => stringifyCsv([['商品コード', '版', '商品名', 'JAN', '価格'], ...catalog(at).map((p) => [p.sku, p.version, p.fields.name, p.fields.jan, p.fields.price])], { bom: true, guardFormulas: true });
  return { create, newVersion, edit, submit, reject, approve, unpublish, live, timelineOf, diff, catalog, catalogCsv };
}
