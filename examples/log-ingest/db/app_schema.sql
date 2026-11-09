-- ログの取り込みと時間窓の集計(log-ingest)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- 取り込み元(クラスタ)ごとの時間窓の状態(JSON)。バッチをまたいで引き継ぐ
CREATE TABLE stream_state (source TEXT PRIMARY KEY, state TEXT NOT NULL, updated_at TEXT NOT NULL);
-- バッチの再送で二重に取り込まないための記録(同じ batch_id は同じ結果を返す)
CREATE TABLE batches (source TEXT NOT NULL, batch_id TEXT NOT NULL, summary TEXT NOT NULL, received_at TEXT NOT NULL, PRIMARY KEY (source, batch_id));
-- 確定した窓の集計。revision は遅れたイベントを足し込んで補正するたびに増える
CREATE TABLE metrics (
  source TEXT NOT NULL, key TEXT NOT NULL, window_start TEXT NOT NULL, window_end TEXT NOT NULL, count INTEGER NOT NULL, sum REAL NOT NULL, min REAL NOT NULL, max REAL NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (source, key, window_start)
);
-- 遅れすぎて確定済みの窓に入れられなかったイベント。pending を再処理で窓へ足し込む(event_id で冪等)
CREATE TABLE late_events (source TEXT NOT NULL, event_id TEXT NOT NULL, key TEXT NOT NULL, at TEXT NOT NULL, value REAL NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending', 'applied')) DEFAULT 'pending', PRIMARY KEY (source, event_id, key));
CREATE TRIGGER metrics_audit_update AFTER UPDATE ON metrics BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('metrics', NEW.source || ':' || NEW.key || ':' || NEW.window_start, 'update', json_object('count', OLD.count, 'revision', OLD.revision), json_object('count', NEW.count, 'revision', NEW.revision), (SELECT actor FROM app_context));
END;
