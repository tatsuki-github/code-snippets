import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { toJstDate } from './lib/jpHolidays';
import { classAge, fiscalYearOf, nurseryClassLabel } from './lib/schoolYear';
import { checkImage, readImageInfo, stripImageMetadata } from './lib/imageMeta';

export class EnError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'EnError'; }
}
export type Actor = { userId: number; role: 'admin' | 'teacher' | 'guardian' };
type Row = Record<string, any>;
/** 写真の価格(税込・円)。 */
export const PRICES = { L: 150, '2L': 400, data: 300 } as const;
export type Size = keyof typeof PRICES;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const today = () => toJstDate(now());
  const fy = () => fiscalYearOf(today());
  const need = (a: Actor, ...roles: Actor['role'][]) => { if (a.role !== 'admin' && !roles.includes(a.role)) throw new EnError('forbidden', 'この操作を行う権限がありません'); };
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const myChildren = (userId: number) => (db.prepare('SELECT child_id FROM guardian_children WHERE user_id = ?').all(userId) as Row[]).map((r) => r.child_id as number);

  const createClass = (a: Actor, i: { fiscalYear: number; classAge: number; name: string }) => {
    need(a);
    return write(a, () => {
      try { return { id: Number(db.prepare('INSERT INTO classes (fiscal_year, class_age, name) VALUES (?, ?, ?)').run(i.fiscalYear, i.classAge, i.name).lastInsertRowid) }; }
      catch (e) { if (/UNIQUE/.test((e as Error).message)) throw new EnError('conflict', 'この年度に同じクラス年齢・名前のクラスがあります'); throw e; }
    });
  };
  /** 入園。今年度のクラス年齢(4/1 時点)で自動的にクラスへ入れる。0〜5 歳児以外・クラス未作成は 422。 */
  const admit = (a: Actor, i: { name: string; birthDate: string }) => {
    need(a, 'teacher');
    if (i.birthDate > today()) throw new EnError('invalid', '生年月日が未来の日付です');
    return write(a, () => {
      const year = fy();
      const age = Math.max(0, classAge(i.birthDate, year)); // 年度の途中で生まれた子は 0 歳児クラス(この園の運用)
      if (!nurseryClassLabel(age)) throw new EnError('invalid', `${year} 年度は ${age} 歳のクラスになるため入園できません`);
      const cls = db.prepare('SELECT * FROM classes WHERE fiscal_year = ? AND class_age = ?').get(year, age) as Row | undefined;
      if (!cls) throw new EnError('invalid', `${year} 年度の ${nurseryClassLabel(age)} クラスがありません`);
      const id = Number(db.prepare('INSERT INTO children (name, birth_date, created_at) VALUES (?, ?, ?)').run(i.name, i.birthDate, iso()).lastInsertRowid);
      db.prepare('INSERT INTO enrollments (child_id, fiscal_year, class_id) VALUES (?, ?, ?)').run(id, year, cls.id);
      return { id, fiscalYear: year, classId: cls.id, className: cls.name, classAge: age };
    });
  };
  const linkGuardian = (a: Actor, userId: number, childId: number) => {
    need(a);
    return write(a, () => {
      const u = db.prepare("SELECT 1 FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE u.id = ? AND r.name = 'guardian'").get(userId);
      if (!u) throw new EnError('invalid', '保護者のアカウントではありません');
      if (!db.prepare('SELECT 1 FROM children WHERE id = ?').get(childId)) throw new EnError('not_found', '園児が見つかりません');
      db.prepare('INSERT OR IGNORE INTO guardian_children (user_id, child_id) VALUES (?, ?)').run(userId, childId);
      return { userId, childId };
    });
  };
  /**
   * 進級(年度の切り替え)。前年度に在籍し退園していない子を、新年度のクラス年齢のクラスへ入れる。5 歳児は卒園。
   * 何度実行しても同じ結果(登録済みは飛ばす)。新年度のクラスが足りなければ、どの年齢が無いかを返して何もしない。
   */
  const promote = (a: Actor, year: number) => {
    need(a);
    return write(a, () => {
      const prev = db.prepare('SELECT c.* FROM enrollments e JOIN children c ON c.id = e.child_id WHERE e.fiscal_year = ? AND (c.withdrawn_on IS NULL OR c.withdrawn_on >= ?)').all(year - 1, `${year}-04-01`) as Row[];
      const plan = prev.map((c) => ({ c, age: classAge(c.birth_date, year) }));
      const ages = [...new Set(plan.filter((p) => p.age <= 5).map((p) => p.age))];
      const missing = ages.filter((age) => !db.prepare('SELECT 1 FROM classes WHERE fiscal_year = ? AND class_age = ?').get(year, age));
      if (missing.length) throw new EnError('invalid', `${year} 年度のクラスが足りません`, { missing: missing.map((x) => nurseryClassLabel(x)) });
      let promoted = 0, graduated = 0;
      for (const { c, age } of plan) {
        if (age > 5) { graduated++; continue; }
        const cls = db.prepare('SELECT id FROM classes WHERE fiscal_year = ? AND class_age = ?').get(year, age) as Row;
        promoted += Number(db.prepare('INSERT OR IGNORE INTO enrollments (child_id, fiscal_year, class_id) VALUES (?, ?, ?)').run(c.id, year, cls.id).changes);
      }
      return { fiscalYear: year, promoted, graduated };
    });
  };

  /** おたよりの作成。classIds が空なら園全体。年度はクラスの年度(全体なら公開日の年度)。 */
  const postNotice = (a: Actor, i: { title: string; body: string; classIds: number[]; publishAt: string }) => {
    need(a, 'teacher');
    return write(a, () => {
      const year = i.classIds.length ? (db.prepare('SELECT fiscal_year FROM classes WHERE id = ?').get(i.classIds[0]!) as Row | undefined)?.fiscal_year : fiscalYearOf(toJstDate(new Date(i.publishAt)));
      if (year === undefined) throw new EnError('invalid', 'クラスが見つかりません');
      for (const c of i.classIds) {
        const row = db.prepare('SELECT fiscal_year FROM classes WHERE id = ?').get(c) as Row | undefined;
        if (!row || row.fiscal_year !== year) throw new EnError('invalid', '宛先のクラスは同じ年度のものにしてください');
      }
      const id = Number(db.prepare('INSERT INTO notices (fiscal_year, title, body, publish_at, created_by) VALUES (?, ?, ?, ?, ?)').run(year, i.title, i.body, i.publishAt, a.userId).lastInsertRowid);
      for (const c of new Set(i.classIds)) db.prepare('INSERT INTO notice_classes (notice_id, class_id) VALUES (?, ?)').run(id, c);
      return { id, fiscalYear: year };
    });
  };
  /** そのおたよりを見られる保護者(宛先のクラスに、その年度に在籍している子の保護者)。 */
  const audience = (n: Row): number[] => {
    const classes = (db.prepare('SELECT class_id FROM notice_classes WHERE notice_id = ?').all(n.id) as Row[]).map((r) => r.class_id as number);
    const sql = `SELECT DISTINCT g.user_id FROM guardian_children g JOIN enrollments e ON e.child_id = g.child_id WHERE e.fiscal_year = ?${classes.length ? ` AND e.class_id IN (${classes.map(() => '?').join(',')})` : ''}`;
    return (db.prepare(sql).all(n.fiscal_year, ...classes) as Row[]).map((r) => r.user_id as number);
  };
  const visibleNotice = (a: Actor, n: Row) => a.role !== 'guardian' || (n.publish_at <= iso() && audience(n).includes(a.userId));
  const listNotices = (a: Actor) => {
    const rows = (db.prepare('SELECT * FROM notices ORDER BY publish_at DESC, id DESC').all() as Row[]).filter((n) => visibleNotice(a, n));
    return rows.map((n) => ({ id: n.id, title: n.title, publishAt: n.publish_at, read: a.role === 'guardian' ? !!db.prepare('SELECT 1 FROM notice_reads WHERE notice_id = ? AND user_id = ?').get(n.id, a.userId) : undefined }));
  };
  const readNotice = (a: Actor, id: number) => {
    const n = db.prepare('SELECT * FROM notices WHERE id = ?').get(id) as Row | undefined;
    if (!n || !visibleNotice(a, n)) throw new EnError('not_found', 'おたよりが見つかりません');
    if (a.role === 'guardian') db.prepare('INSERT OR IGNORE INTO notice_reads (notice_id, user_id, read_at) VALUES (?, ?, ?)').run(id, a.userId, iso());
    return { id: n.id, title: n.title, body: n.body, publishAt: n.publish_at };
  };
  /** 既読の状況(保育士向け)。未読の保護者に声をかけられるよう一覧で返す。 */
  const readStatus = (a: Actor, id: number) => {
    need(a, 'teacher');
    const n = db.prepare('SELECT * FROM notices WHERE id = ?').get(id) as Row | undefined;
    if (!n) throw new EnError('not_found', 'おたよりが見つかりません');
    const users = audience(n);
    const read = new Set((db.prepare('SELECT user_id FROM notice_reads WHERE notice_id = ?').all(id) as Row[]).map((r) => r.user_id as number));
    const email = (u: number) => (db.prepare('SELECT email FROM users WHERE id = ?').get(u) as Row).email as string;
    return { total: users.length, read: users.filter((u) => read.has(u)).length, unread: users.filter((u) => !read.has(u)).map(email).sort() };
  };

  const createAlbum = (a: Actor, i: { title: string; saleFrom: string; saleTo: string }) => {
    need(a, 'teacher');
    if (i.saleTo < i.saleFrom) throw new EnError('invalid', '販売期間の終わりが始まりより前です');
    return write(a, () => ({ id: Number(db.prepare('INSERT INTO albums (title, sale_from, sale_to, created_by) VALUES (?, ?, ?, ?)').run(i.title, i.saleFrom, i.saleTo, a.userId).lastInsertRowid) }));
  };
  /** 写真の登録。形式・画素数を検査し、撮影場所(GPS)などのメタデータを除いて保存する。写っている子どもを 1 人以上指定する。 */
  const addPhoto = (a: Actor, albumId: number, bytes: Uint8Array, childIds: number[]) => {
    need(a, 'teacher');
    const issues = checkImage(bytes, { maxBytes: 5 * 1024 * 1024, maxPixels: 40_000_000, formats: ['jpeg', 'png'] });
    if (issues.length) throw new EnError('invalid', '画像を確認してください', issues);
    if (childIds.length === 0) throw new EnError('invalid', '写っている子どもを指定してください');
    const clean = stripImageMetadata(bytes);
    const info = readImageInfo(clean)!;
    return write(a, () => {
      if (!db.prepare('SELECT 1 FROM albums WHERE id = ?').get(albumId)) throw new EnError('not_found', 'アルバムが見つかりません');
      for (const c of childIds) if (!db.prepare('SELECT 1 FROM children WHERE id = ?').get(c)) throw new EnError('invalid', `園児が見つかりません: ${c}`);
      const id = Number(db.prepare('INSERT INTO photos (album_id, mime, bytes, width, height, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(albumId, `image/${info.format}`, clean, info.width, info.height, iso()).lastInsertRowid);
      for (const c of new Set(childIds)) db.prepare('INSERT INTO photo_children (photo_id, child_id) VALUES (?, ?)').run(id, c);
      return { id, width: info.width, height: info.height };
    });
  };
  /** 保護者は、自分の子どもが写っている写真だけ見られる。 */
  const canSeePhoto = (a: Actor, photoId: number) => {
    if (a.role !== 'guardian') return true;
    const kids = myChildren(a.userId);
    return kids.length > 0 && !!db.prepare(`SELECT 1 FROM photo_children WHERE photo_id = ? AND child_id IN (${kids.map(() => '?').join(',')})`).get(photoId, ...kids);
  };
  const albumPhotos = (a: Actor, albumId: number) => {
    const al = db.prepare('SELECT * FROM albums WHERE id = ?').get(albumId) as Row | undefined;
    if (!al) throw new EnError('not_found', 'アルバムが見つかりません');
    const photos = (db.prepare('SELECT id, width, height FROM photos WHERE album_id = ? ORDER BY id').all(albumId) as Row[]).filter((p) => canSeePhoto(a, p.id));
    return { album: { id: al.id, title: al.title, saleFrom: al.sale_from, saleTo: al.sale_to, onSale: al.sale_from <= today() && today() <= al.sale_to }, photos: photos.map((p) => ({ ...p })) };
  };
  const photoBytes = (a: Actor, id: number) => {
    const p = db.prepare('SELECT mime, bytes FROM photos WHERE id = ?').get(id) as Row | undefined;
    if (!p || !canSeePhoto(a, id)) throw new EnError('not_found', '写真が見つかりません');
    return { mime: p.mime as string, bytes: new Uint8Array(p.bytes) };
  };
  /** 写真の注文。見られない写真・販売期間外は 422。価格はサーバーの表で決める(画面から送られた金額は使わない)。 */
  const order = (a: Actor, items: { photoId: number; size: Size; qty: number }[]) => {
    need(a, 'guardian');
    return write(a, () => {
      let total = 0;
      for (const it of items) {
        const p = db.prepare('SELECT a.sale_from, a.sale_to FROM photos p JOIN albums a ON a.id = p.album_id WHERE p.id = ?').get(it.photoId) as Row | undefined;
        if (!p || !canSeePhoto(a, it.photoId)) throw new EnError('invalid', `注文できない写真です: ${it.photoId}`);
        if (today() < p.sale_from || today() > p.sale_to) throw new EnError('invalid', `販売期間外の写真です(${p.sale_from}〜${p.sale_to})`);
        if (it.size === 'data' && it.qty !== 1) throw new EnError('invalid', 'データ購入は 1 枚ずつです');
        total += PRICES[it.size] * it.qty;
      }
      const { number } = issueNumber(db, { prefix: 'ORD', period: 'month', width: 4 }, now());
      const id = Number(db.prepare('INSERT INTO orders (number, user_id, total, created_at) VALUES (?, ?, ?, ?)').run(number, a.userId, total, iso()).lastInsertRowid);
      for (const it of items) db.prepare('INSERT INTO order_items (order_id, photo_id, size, unit_price, qty) VALUES (?, ?, ?, ?, ?)').run(id, it.photoId, it.size, PRICES[it.size], it.qty);
      return { number, total };
    });
  };
  return { createClass, admit, linkGuardian, promote, postNotice, listNotices, readNotice, readStatus, createAlbum, addPhoto, albumPhotos, photoBytes, order };
}
