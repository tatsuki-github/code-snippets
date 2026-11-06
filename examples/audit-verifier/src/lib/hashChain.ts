import type { DatabaseSync } from 'node:sqlite';
import { canonicalize, sha256Hex } from './canonicalJson';

/** 前提テーブルとトリガー（SQLite）。更新・削除の禁止に加え、連番の飛びと前の行とのつながりの不整合も DB で拒否する。PostgreSQL では同等のトリガー関数にする。 */
export const EVENT_LOG_SQL = `
CREATE TABLE event_log (
  tenant_id TEXT NOT NULL,
  seq       INTEGER NOT NULL CHECK (seq >= 1),
  at        TEXT NOT NULL,
  actor     TEXT NOT NULL,
  type      TEXT NOT NULL,
  subject   TEXT NOT NULL,
  payload   TEXT NOT NULL CHECK (json_valid(payload)),
  prev_hash TEXT NOT NULL,
  hash      TEXT NOT NULL,
  PRIMARY KEY (tenant_id, seq)
);
CREATE TRIGGER event_log_no_update BEFORE UPDATE ON event_log BEGIN SELECT RAISE(ABORT, 'event_log is append-only'); END;
CREATE TRIGGER event_log_no_delete BEFORE DELETE ON event_log BEGIN SELECT RAISE(ABORT, 'event_log is append-only'); END;
-- 連番の飛び・前の記録とのつながりの不整合は DB でも拒否する（ハッシュそのものの検証はアプリ側 verifyChain）
CREATE TRIGGER event_log_chain_check BEFORE INSERT ON event_log
WHEN NEW.seq <> COALESCE((SELECT MAX(seq) FROM event_log WHERE tenant_id = NEW.tenant_id), 0) + 1
  OR NEW.prev_hash <> COALESCE((SELECT hash FROM event_log WHERE tenant_id = NEW.tenant_id AND seq = NEW.seq - 1), 'sha256:genesis')
BEGIN SELECT RAISE(ABORT, 'event_log chain broken'); END;
`;

/**
 * 改ざん検知つきの追記型ログ（ハッシュチェーン）。
 * 各行のハッシュに「直前の行のハッシュ」を含めるので、途中の行を書き換える・消す・差し込むと以降のハッシュが合わなくなる。
 * DB のトリガーで UPDATE/DELETE を禁止していても、DB 管理者がトリガーごと外せば書き換えられる。
 * そこで verifyChain が全行を再計算し、さらに「外部に保管した先頭ハッシュ（アンカー）」と照合できるようにしている。
 * 末尾までを整合的に作り直された場合はアンカーでしか見抜けないので、アンカーは DB の外（別システム・紙・別アカウントの WORM ストレージ）に定期保管すること。
 *
 * 前提テーブル: event_log(tenant_id, seq, at, actor, type, subject, payload TEXT, prev_hash, hash)（PRIMARY KEY (tenant_id, seq)）。
 * 呼び出しは transaction() の中で行う（BEGIN IMMEDIATE で採番の競合を防ぐ）。
 */
export const GENESIS = 'sha256:genesis';
export type ChainEvent = { at: string; actor: string; type: string; subject: string; payload: unknown };
export type ChainRow = { tenant_id: string; seq: number; at: string; actor: string; type: string; subject: string; payload: string; prev_hash: string; hash: string };
export type Anchor = { seq: number; hash: string };

const hashRow = (tenantId: string, seq: number, prev: string, e: { at: string; actor: string; type: string; subject: string; payload: string }): string =>
  `sha256:${sha256Hex(canonicalize({ v: 1, tenant: tenantId, seq, prev, at: e.at, actor: e.actor, type: e.type, subject: e.subject, payload: e.payload }))}`;

export function appendEvent(db: DatabaseSync, tenantId: string, e: ChainEvent, table = 'event_log'): Anchor {
  if (!/^[a-z_]+$/.test(table)) throw new RangeError('invalid table name');
  const last = db.prepare(`SELECT seq, hash FROM ${table} WHERE tenant_id = ? ORDER BY seq DESC LIMIT 1`).get(tenantId) as { seq: number; hash: string } | undefined;
  const seq = (last?.seq ?? 0) + 1;
  const prev = last?.hash ?? GENESIS;
  const payload = canonicalize(e.payload); // 文字列として保存し、検証時もこの文字列そのものをハッシュする（JSON の再整形で変わらない）
  const hash = hashRow(tenantId, seq, prev, { ...e, payload });
  db.prepare(`INSERT INTO ${table} (tenant_id, seq, at, actor, type, subject, payload, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(tenantId, seq, e.at, e.actor, e.type, e.subject, payload, prev, hash);
  return { seq, hash };
}

export type ChainVerification = { ok: true; count: number; head: Anchor | null } | { ok: false; count: number; brokenAt: number; reason: 'hash_mismatch' | 'prev_mismatch' | 'seq_gap' | 'anchor_mismatch' | 'anchor_missing' };
/** 全行を seq 順に再計算する。anchor を渡すと、その時点の seq のハッシュが一致するかも確認する（末尾の切り詰め・作り直しの検知）。 */
export function verifyChain(db: DatabaseSync, tenantId: string, opts: { anchor?: Anchor; table?: string } = {}): ChainVerification {
  const table = opts.table ?? 'event_log';
  if (!/^[a-z_]+$/.test(table)) throw new RangeError('invalid table name');
  let prev = GENESIS; let expected = 1; let count = 0; let head: Anchor | null = null; let anchorSeen = false;
  for (const r of db.prepare(`SELECT * FROM ${table} WHERE tenant_id = ? ORDER BY seq`).iterate(tenantId) as Iterable<ChainRow>) {
    if (r.seq !== expected) return { ok: false, count, brokenAt: expected, reason: 'seq_gap' };
    if (r.prev_hash !== prev) return { ok: false, count, brokenAt: r.seq, reason: 'prev_mismatch' };
    if (hashRow(tenantId, r.seq, r.prev_hash, r) !== r.hash) return { ok: false, count, brokenAt: r.seq, reason: 'hash_mismatch' };
    if (opts.anchor && r.seq === opts.anchor.seq) { if (r.hash !== opts.anchor.hash) return { ok: false, count, brokenAt: r.seq, reason: 'anchor_mismatch' }; anchorSeen = true; }
    prev = r.hash; expected++; count++; head = { seq: r.seq, hash: r.hash };
  }
  if (opts.anchor && !anchorSeen) return { ok: false, count, brokenAt: opts.anchor.seq, reason: 'anchor_missing' }; // アンカーより前で切り詰められた
  return { ok: true, count, head };
}
