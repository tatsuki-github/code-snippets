import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { areaSquareMeters, bboxAround, bboxOf, centroid, distanceToGeometryMeters, geometryContainsPoint, lengthMeters, roundCoordinates, validateFeatureCollection, validateGeometry, type BBox, type Feature, type FeatureCollection, type Geometry, type Position } from './lib/geoJson';
import { transaction, withActor } from './lib/sqliteDb';

export class GeoError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'conflict' | 'invalid' | 'too_broad', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'GeoError';
  }
}
export type Actor = { id: number; role: 'admin' | 'member' };
export type Level = 'viewer' | 'editor' | 'owner';
const RANK: Record<Level, number> = { viewer: 1, editor: 2, owner: 3 };

export const LIMITS = { featuresPerImport: 5000, verticesPerFeature: 10_000, verticesPerImport: 200_000, propertiesBytes: 20_000, scanRows: 20_000, queryLimit: 1000, linkMaxHours: 24 * 30 };

type LayerRow = { id: string; name: string; description: string; owner_id: number; created_at: string };
type FeatureRow = { id: string; layer_id: string; geometry: string; properties: string; version: number; created_at: string; updated_at: string; created_by: number };

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const toFeature = (r: FeatureRow): Feature & { id: string; version: number } => ({ type: 'Feature', id: r.id, version: r.version, geometry: JSON.parse(r.geometry) as Geometry, properties: JSON.parse(r.properties) as Record<string, unknown> });

export type Query = { bbox?: BBox; near?: { lng: number; lat: number; radius: number }; contains?: Position; type?: string; limit: number };

export function createLayers(db: DatabaseSync, now: () => Date = () => new Date()) {
  const iso = () => now().toISOString();

  /** 自分がそのレイヤーに持つ権限。管理者・所有者は owner、共有されていれば viewer/editor、無ければ null。 */
  function levelOf(a: Actor, layerId: string): { layer: LayerRow; level: Level } | null {
    const layer = db.prepare('SELECT id, name, description, owner_id, created_at FROM layers WHERE id = ? AND deleted_at IS NULL').get(layerId) as LayerRow | undefined;
    if (!layer) return null;
    if (a.role === 'admin' || layer.owner_id === a.id) return { layer, level: 'owner' };
    const sh = db.prepare('SELECT permission FROM layer_shares WHERE layer_id = ? AND user_id = ?').get(layerId, a.id) as { permission: 'viewer' | 'editor' } | undefined;
    return sh ? { layer, level: sh.permission } : null;
  }
  /** 見えないレイヤーは「存在しない」(404)、見えるが権限が足りなければ 403。ID の推測で存在を探られないようにする。 */
  function need(a: Actor, layerId: string, min: Level) {
    const r = levelOf(a, layerId);
    if (!r) throw new GeoError('not_found', 'レイヤーが見つかりません');
    if (RANK[r.level] < RANK[min]) throw new GeoError('forbidden', 'この操作を行う権限がありません');
    return r;
  }

  function createLayer(a: Actor, input: { name: string; description?: string }) {
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO layers (id, name, description, owner_id) VALUES (?, ?, ?, ?)').run(id, input.name, input.description ?? '', a.id);
    return { id, name: input.name, description: input.description ?? '', level: 'owner' as Level };
  }
  function listLayers(a: Actor) {
    const rows = (a.role === 'admin'
      ? db.prepare("SELECT l.*, 'owner' AS level FROM layers l WHERE l.deleted_at IS NULL ORDER BY l.created_at")
      : db.prepare(`SELECT l.*, CASE WHEN l.owner_id = ?1 THEN 'owner' ELSE s.permission END AS level FROM layers l LEFT JOIN layer_shares s ON s.layer_id = l.id AND s.user_id = ?1
          WHERE l.deleted_at IS NULL AND (l.owner_id = ?1 OR s.user_id IS NOT NULL) ORDER BY l.created_at`)).all(...(a.role === 'admin' ? [] : [a.id])) as (LayerRow & { level: Level })[];
    return rows.map((r) => ({ id: r.id, name: r.name, description: r.description, level: r.level }));
  }
  function deleteLayer(a: Actor, id: string) {
    need(a, id, 'owner');
    transaction(db, () => {
      db.prepare('UPDATE layers SET deleted_at = ? WHERE id = ?').run(iso(), id);
      db.prepare('UPDATE layer_links SET revoked_at = ? WHERE layer_id = ? AND revoked_at IS NULL').run(iso(), id); // 共有リンクも同時に無効化
    });
  }

  function share(a: Actor, layerId: string, email: string, permission: 'viewer' | 'editor') {
    const { layer } = need(a, layerId, 'owner');
    const u = db.prepare("SELECT id FROM users WHERE email = ? AND deleted_at IS NULL AND status = 'active'").get(email.toLowerCase()) as { id: number } | undefined;
    if (!u) throw new GeoError('invalid', 'そのメールアドレスのユーザーはいません'); // 共有先を探る用途の列挙は管理画面の範囲に限る
    if (u.id === layer.owner_id) throw new GeoError('invalid', '所有者には共有できません');
    db.prepare('INSERT INTO layer_shares (layer_id, user_id, permission) VALUES (?, ?, ?) ON CONFLICT (layer_id, user_id) DO UPDATE SET permission = excluded.permission').run(layerId, u.id, permission);
  }
  function unshare(a: Actor, layerId: string, userId: number) {
    need(a, layerId, 'owner');
    db.prepare('DELETE FROM layer_shares WHERE layer_id = ? AND user_id = ?').run(layerId, userId);
  }
  /** 閲覧専用の共有リンク。トークンはこの戻り値でしか見られない(DB にはハッシュのみ)。 */
  function createLink(a: Actor, layerId: string, ttlHours: number) {
    need(a, layerId, 'owner');
    if (!(ttlHours > 0 && ttlHours <= LIMITS.linkMaxHours)) throw new GeoError('invalid', `有効期間は 1〜${LIMITS.linkMaxHours} 時間で指定してください`);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now().getTime() + ttlHours * 3600_000).toISOString();
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO layer_links (id, layer_id, token_hash, expires_at, created_by) VALUES (?, ?, ?, ?, ?)').run(id, layerId, sha256(token), expiresAt, a.id);
    return { id, token, expiresAt };
  }
  function revokeLink(a: Actor, layerId: string, linkId: string) {
    need(a, layerId, 'owner');
    if (db.prepare('UPDATE layer_links SET revoked_at = ? WHERE id = ? AND layer_id = ? AND revoked_at IS NULL').run(iso(), linkId, layerId).changes === 0) throw new GeoError('not_found', 'リンクが見つかりません');
  }
  function layerOfLink(token: string): string {
    const r = db.prepare(`SELECT k.layer_id FROM layer_links k JOIN layers l ON l.id = k.layer_id
      WHERE k.token_hash = ? AND k.revoked_at IS NULL AND k.expires_at > ? AND l.deleted_at IS NULL`).get(sha256(token), iso()) as { layer_id: string } | undefined;
    if (!r) throw new GeoError('not_found', 'リンクが無効か、期限が切れています'); // 無効・期限切れ・失効を区別しない
    return r.layer_id;
  }

  // ---- 図形
  function prepare(f: unknown, label: string): { geometry: Geometry; properties: Record<string, unknown>; bbox: BBox } {
    const errs = validateFeatureCollection({ type: 'FeatureCollection', features: [f] }, { maxFeatures: 1, maxVertices: LIMITS.verticesPerFeature });
    if (errs.length) throw new GeoError('invalid', `${label}: ${errs[0]}`, errs);
    const feat = f as Feature;
    const properties = feat.properties ?? {};
    if (JSON.stringify(properties).length > LIMITS.propertiesBytes) throw new GeoError('invalid', `${label}: properties が大きすぎます(${LIMITS.propertiesBytes}文字まで)`);
    const geometry = roundCoordinates(feat.geometry, 6);
    return { geometry, properties, bbox: bboxOf(geometry) };
  }
  const insertFeature = (layerId: string, actorId: number, p: ReturnType<typeof prepare>) => {
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO features (id, layer_id, geometry_type, geometry, min_lng, min_lat, max_lng, max_lat, properties, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, layerId, p.geometry.type, JSON.stringify(p.geometry), p.bbox[0], p.bbox[1], p.bbox[2], p.bbox[3], JSON.stringify(p.properties), actorId);
    return id;
  };
  function addFeature(a: Actor, layerId: string, feature: unknown) {
    need(a, layerId, 'editor');
    const p = prepare(feature, 'feature');
    return withActor(db, `user:${a.id}`, () => ({ id: insertFeature(layerId, a.id, p) }));
  }
  /** FeatureCollection の一括取り込み。1 件でも不正なら全体を取り消す(途中までの取り込みを残さない)。 */
  function importFeatures(a: Actor, layerId: string, fc: unknown) {
    need(a, layerId, 'editor');
    const errs = validateFeatureCollection(fc, { maxFeatures: LIMITS.featuresPerImport, maxVertices: LIMITS.verticesPerImport });
    if (errs.length) throw new GeoError('invalid', errs[0]!, errs);
    const prepared = (fc as FeatureCollection).features.map((f, i) => prepare(f, `features[${i}]`));
    const ids = withActor(db, `user:${a.id}`, () => transaction(db, () => prepared.map((p) => insertFeature(layerId, a.id, p))));
    return { imported: ids.length, ids };
  }
  function updateFeature(a: Actor, featureId: string, input: { version: number; geometry?: unknown; properties?: Record<string, unknown> }) {
    const row = db.prepare('SELECT * FROM features WHERE id = ? AND deleted_at IS NULL').get(featureId) as (FeatureRow & { geometry_type: string }) | undefined;
    if (!row) throw new GeoError('not_found', '図形が見つかりません');
    need(a, row.layer_id, 'editor');
    const base = toFeature(row);
    const p = prepare({ type: 'Feature', geometry: input.geometry ?? base.geometry, properties: input.properties ?? base.properties }, 'feature');
    // 楽観ロック: 画面を開いてから他の人が更新していたら 409(上書きしない)
    const r = withActor(db, `user:${a.id}`, () => db.prepare(`UPDATE features SET geometry_type = ?, geometry = ?, min_lng = ?, min_lat = ?, max_lng = ?, max_lat = ?, properties = ?, version = version + 1, updated_at = ?
      WHERE id = ? AND version = ? AND deleted_at IS NULL`).run(p.geometry.type, JSON.stringify(p.geometry), p.bbox[0], p.bbox[1], p.bbox[2], p.bbox[3], JSON.stringify(p.properties), iso(), featureId, input.version));
    if (r.changes === 0) throw new GeoError('conflict', '他のユーザーが先に更新しました。最新の内容を取得し直してください');
    return toFeature(db.prepare('SELECT * FROM features WHERE id = ?').get(featureId) as FeatureRow);
  }
  function deleteFeature(a: Actor, featureId: string) {
    const row = db.prepare('SELECT layer_id FROM features WHERE id = ? AND deleted_at IS NULL').get(featureId) as { layer_id: string } | undefined;
    if (!row) throw new GeoError('not_found', '図形が見つかりません');
    need(a, row.layer_id, 'editor');
    withActor(db, `user:${a.id}`, () => db.prepare('UPDATE features SET deleted_at = ?, version = version + 1 WHERE id = ?').run(iso(), featureId));
  }
  function history(a: Actor, featureId: string) {
    const row = db.prepare('SELECT layer_id FROM features WHERE id = ?').get(featureId) as { layer_id: string } | undefined;
    if (!row) throw new GeoError('not_found', '図形が見つかりません');
    need(a, row.layer_id, 'editor');
    return (db.prepare("SELECT action, old_values AS oldValues, new_values AS newValues, actor, changed_at AS changedAt FROM audit_log WHERE table_name = 'features' AND row_id = ? ORDER BY id").all(featureId) as Record<string, string | null>[])
      .map((r) => ({ ...r, oldValues: r.oldValues ? JSON.parse(r.oldValues) : null, newValues: r.newValues ? JSON.parse(r.newValues) : null }));
  }

  // ---- 空間検索
  function query(layerId: string, q: Query) {
    // 1) 外接矩形で DB 側を絞る(索引が効く)  2) 絞った行だけ厳密に判定する
    const where = ['layer_id = ?', 'deleted_at IS NULL'];
    const args: SQLInputValue[] = [layerId];
    const box = (b: BBox) => { where.push('max_lng >= ? AND min_lng <= ? AND max_lat >= ? AND min_lat <= ?'); args.push(b[0], b[2], b[1], b[3]); };
    if (q.bbox) box(q.bbox);
    if (q.near) box(bboxAround({ lat: q.near.lat, lng: q.near.lng }, q.near.radius));
    if (q.contains) box([q.contains[0], q.contains[1], q.contains[0], q.contains[1]]);
    if (q.type) { where.push('geometry_type = ?'); args.push(q.type); }
    const rows = db.prepare(`SELECT * FROM features WHERE ${where.join(' AND ')} LIMIT ${LIMITS.scanRows + 1}`).all(...args) as FeatureRow[];
    if (rows.length > LIMITS.scanRows) throw new GeoError('too_broad', '検索範囲が広すぎます。範囲を狭めてください');
    let out = rows.map((r) => ({ f: toFeature(r), distance: null as number | null }));
    if (q.near) {
      out = out.map((x) => ({ ...x, distance: Math.round(distanceToGeometryMeters(x.f.geometry, q.near!)) })).filter((x) => x.distance! <= q.near!.radius).sort((p, r) => p.distance! - r.distance!);
    }
    if (q.contains) out = out.filter((x) => geometryContainsPoint(x.f.geometry, q.contains!));
    return { total: out.length, truncated: out.length > q.limit, features: out.slice(0, q.limit).map((x) => ({ ...x.f, ...(x.distance !== null ? { distance: x.distance } : {}) })) };
  }
  function queryLayer(a: Actor, layerId: string, q: Query) {
    need(a, layerId, 'viewer');
    return query(layerId, q);
  }
  function queryByLink(token: string, q: Query) {
    return query(layerOfLink(token), q);
  }
  function exportLayer(a: Actor, layerId: string): FeatureCollection {
    need(a, layerId, 'viewer');
    const rows = db.prepare('SELECT * FROM features WHERE layer_id = ? AND deleted_at IS NULL ORDER BY created_at, id').all(layerId) as FeatureRow[];
    return { type: 'FeatureCollection', features: rows.map(toFeature) };
  }
  function stats(a: Actor, layerId: string) {
    need(a, layerId, 'viewer');
    const rows = db.prepare('SELECT geometry FROM features WHERE layer_id = ? AND deleted_at IS NULL').all(layerId) as { geometry: string }[];
    const byType: Record<string, number> = {};
    let area = 0, length = 0;
    let bbox: BBox | null = null;
    for (const r of rows) {
      const g = JSON.parse(r.geometry) as Geometry;
      byType[g.type] = (byType[g.type] ?? 0) + 1;
      area += areaSquareMeters(g);
      length += lengthMeters(g);
      const b = bboxOf(g);
      bbox = bbox ? [Math.min(bbox[0], b[0]), Math.min(bbox[1], b[1]), Math.max(bbox[2], b[2]), Math.max(bbox[3], b[3])] : b;
    }
    return { count: rows.length, byType, areaSquareMeters: Math.round(area), lengthMeters: Math.round(length), bbox, center: bbox ? centroid({ type: 'Polygon', coordinates: [[[bbox[0], bbox[1]], [bbox[2], bbox[1]], [bbox[2], bbox[3]], [bbox[0], bbox[3]], [bbox[0], bbox[1]]]] }) : null };
  }

  return { createLayer, listLayers, deleteLayer, share, unshare, createLink, revokeLink, addFeature, importFeatures, updateFeature, deleteFeature, history, queryLayer, queryByLink, exportLayer, stats, validateGeometry };
}
export type Layers = ReturnType<typeof createLayers>;
