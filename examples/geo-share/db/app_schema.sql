-- 空間情報共有(geo-share)の業務テーブル。rbac_schema.sql(ユーザー)、audit_log.sql を先に適用する。
-- 座標は [経度, 緯度](GeoJSON と同じ)。図形の外接矩形(min/max)を列に持ち、範囲検索の絞り込みに使う。
INSERT INTO roles (name) VALUES ('admin'), ('member');

CREATE TABLE layers (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  owner_id    INTEGER NOT NULL REFERENCES users (id),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at  TEXT
);
-- 共有: 特定のユーザーへ viewer(閲覧)/editor(編集)
CREATE TABLE layer_shares (
  layer_id   TEXT NOT NULL REFERENCES layers (id),
  user_id    INTEGER NOT NULL REFERENCES users (id),
  permission TEXT NOT NULL CHECK (permission IN ('viewer', 'editor')),
  PRIMARY KEY (layer_id, user_id)
);
-- 共有リンク(ログイン不要の閲覧専用)。トークンそのものは保存せずハッシュだけ持つ
CREATE TABLE layer_links (
  id         TEXT PRIMARY KEY,
  layer_id   TEXT NOT NULL REFERENCES layers (id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_by INTEGER NOT NULL REFERENCES users (id)
);

CREATE TABLE features (
  id            TEXT PRIMARY KEY,
  layer_id      TEXT NOT NULL REFERENCES layers (id),
  geometry_type TEXT NOT NULL CHECK (geometry_type IN ('Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon')),
  geometry      TEXT NOT NULL CHECK (json_valid(geometry)),
  min_lng       REAL NOT NULL, min_lat REAL NOT NULL, max_lng REAL NOT NULL, max_lat REAL NOT NULL,
  properties    TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(properties)),
  version       INTEGER NOT NULL DEFAULT 1,
  created_by    INTEGER NOT NULL REFERENCES users (id),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at    TEXT,
  CHECK (min_lng <= max_lng AND min_lat <= max_lat)
);
CREATE INDEX ix_features_bbox ON features (layer_id, min_lng, max_lng, min_lat, max_lat) WHERE deleted_at IS NULL;

-- 図形の変更履歴(誰がいつ何を変えたか)。geometry は大きいので履歴には型と外接矩形、properties とバージョンを残す
CREATE TRIGGER features_audit_insert AFTER INSERT ON features BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor)
  VALUES ('features', NEW.id, 'insert', json_object('layer_id', NEW.layer_id, 'type', NEW.geometry_type, 'properties', json(NEW.properties), 'version', NEW.version), (SELECT actor FROM app_context));
END;
CREATE TRIGGER features_audit_update AFTER UPDATE ON features BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('features', NEW.id, 'update',
          json_object('type', OLD.geometry_type, 'properties', json(OLD.properties), 'version', OLD.version, 'deleted_at', OLD.deleted_at, 'geometry_changed', OLD.geometry <> NEW.geometry),
          json_object('type', NEW.geometry_type, 'properties', json(NEW.properties), 'version', NEW.version, 'deleted_at', NEW.deleted_at), (SELECT actor FROM app_context));
END;
