-- 勤怠ハブ（kintai-hub）の業務テーブル。rbac_schema.sql（スタッフ=社労士事務所側のユーザー）、audit_log.sql を先に適用する。
-- 日時は UTC の ISO 文字列（ミリ秒まで固定長）で保存し、日付の区切り・深夜帯などの判定だけ JST で行う。

INSERT INTO roles (name) VALUES ('admin'), ('operator');

-- 顧問先（クライアント企業）と、その勤怠ルール
CREATE TABLE clients (
  id             INTEGER PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE CHECK (code GLOB '[A-Z0-9]*' AND length(code) BETWEEN 2 AND 12 AND code NOT GLOB '*[^A-Z0-9]*'),
  name           TEXT NOT NULL,
  closing_day    INTEGER NOT NULL DEFAULT 0 CHECK (closing_day BETWEEN 0 AND 28),  -- 締め日（0=末日）
  round_unit_min INTEGER NOT NULL DEFAULT 1 CHECK (round_unit_min IN (1, 5, 10, 15, 30)),  -- 丸め単位。1=丸めなし（原則）
  break_minutes  INTEGER NOT NULL DEFAULT 60 CHECK (break_minutes BETWEEN 0 AND 180),  -- 休憩の打刻がない日に差し引く休憩
  break_after_min INTEGER NOT NULL DEFAULT 360 CHECK (break_after_min >= 0),  -- この分数を超えて働いた日だけ差し引く
  legal_holiday_weekday INTEGER NOT NULL DEFAULT 0 CHECK (legal_holiday_weekday BETWEEN -1 AND 6),  -- 法定休日の曜日（0=日、-1=なし）
  version        INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE employees (
  id            INTEGER PRIMARY KEY,
  client_id     INTEGER NOT NULL REFERENCES clients (id),
  code          TEXT NOT NULL CHECK (length(code) BETWEEN 1 AND 20),  -- 顧問先内で一意な社員番号
  name          TEXT NOT NULL,
  pin_hash      TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  failed_count  INTEGER NOT NULL DEFAULT 0,
  locked_until  TEXT,
  version       INTEGER NOT NULL DEFAULT 1,
  UNIQUE (client_id, code)
);

CREATE TABLE punches (
  id          INTEGER PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees (id),
  kind        TEXT NOT NULL CHECK (kind IN ('in', 'out', 'break_start', 'break_end')),
  at          TEXT NOT NULL,
  source      TEXT NOT NULL CHECK (source IN ('web', 'staff')),
  idempotency_key TEXT,                 -- 端末の再送（電波不良での連打）を 1 回にする
  note        TEXT,
  voided_at   TEXT,                     -- 削除は取り消し印（履歴を残す）
  void_reason TEXT,
  created_by  TEXT NOT NULL
);
CREATE INDEX idx_punches_emp_at ON punches (employee_id, at);
CREATE UNIQUE INDEX ux_punches_idem ON punches (employee_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

-- 給与明細などの配布書類。誤送信防止: 宛先とファイル名の突き合わせ + 別のスタッフによる承認がないと公開されない
CREATE TABLE documents (
  id           INTEGER PRIMARY KEY,
  client_id    INTEGER NOT NULL REFERENCES clients (id),
  employee_id  INTEGER NOT NULL REFERENCES employees (id),
  title        TEXT NOT NULL,
  original_name TEXT NOT NULL,
  storage_key  TEXT NOT NULL UNIQUE,
  sha256       TEXT NOT NULL,
  size         INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'published', 'rejected')),
  uploaded_by  INTEGER NOT NULL REFERENCES users (id),
  reviewed_by  INTEGER REFERENCES users (id),
  reviewed_at  TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (status = 'pending_review' OR (reviewed_by IS NOT NULL AND reviewed_by <> uploaded_by))  -- 承認者はアップロード者と別人（DB でも保証）
);
CREATE INDEX idx_documents_emp ON documents (employee_id, status);
CREATE TABLE document_downloads (document_id INTEGER NOT NULL REFERENCES documents (id), at TEXT NOT NULL, ip TEXT);

-- 外部システム（給与ソフト等）連携の API キー。キー本体は保存せず SHA-256 のみ
CREATE TABLE api_keys (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  key_hash   TEXT NOT NULL UNIQUE,
  client_id  INTEGER REFERENCES clients (id),  -- 指定すると、その顧問先のデータだけ読める
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at TEXT
);

CREATE TRIGGER punches_audit_insert AFTER INSERT ON punches BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor)
  VALUES ('punches', NEW.id, 'insert', json_object('employee_id', NEW.employee_id, 'kind', NEW.kind, 'at', NEW.at, 'source', NEW.source, 'note', NEW.note), (SELECT actor FROM app_context));
END;
CREATE TRIGGER punches_audit_update AFTER UPDATE ON punches BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('punches', NEW.id, 'update', json_object('at', OLD.at, 'voided_at', OLD.voided_at), json_object('at', NEW.at, 'voided_at', NEW.voided_at, 'void_reason', NEW.void_reason), (SELECT actor FROM app_context));
END;
CREATE TRIGGER clients_audit_update AFTER UPDATE ON clients BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('clients', NEW.id, 'update',
          json_object('closing_day', OLD.closing_day, 'round_unit_min', OLD.round_unit_min, 'break_minutes', OLD.break_minutes, 'legal_holiday_weekday', OLD.legal_holiday_weekday),
          json_object('closing_day', NEW.closing_day, 'round_unit_min', NEW.round_unit_min, 'break_minutes', NEW.break_minutes, 'legal_holiday_weekday', NEW.legal_holiday_weekday), (SELECT actor FROM app_context));
END;
CREATE TRIGGER documents_audit_update AFTER UPDATE ON documents BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('documents', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status, 'reviewed_by', NEW.reviewed_by), (SELECT actor FROM app_context));
END;
