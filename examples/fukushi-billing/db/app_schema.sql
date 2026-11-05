-- 相談支援事業所の請求業務（fukushi-billing）の業務テーブル。rbac_schema.sql（職員）、audit_log.sql を先に適用する。
-- 個人を特定できる項目（氏名・生年月日・受給者証番号）は列単位で暗号化して保存する（fieldCrypto）。*_enc は暗号文、*_idx は完全一致検索用の索引値。
INSERT INTO roles (name) VALUES ('admin'), ('staff');

CREATE TABLE office (  -- 事業所（1 行だけ）
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  office_no        TEXT NOT NULL CHECK (office_no GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),  -- 事業所番号 10 桁
  name             TEXT NOT NULL,
  unit_price_milli INTEGER NOT NULL CHECK (unit_price_milli BETWEEN 1000 AND 20000),  -- 1 単位の単価（地域区分）を 1/1000 円で。10.70 円 = 10700
  copay_percent    INTEGER NOT NULL DEFAULT 0 CHECK (copay_percent BETWEEN 0 AND 10),  -- 利用者負担の割合（相談支援は通常 0）
  version          INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE service_codes (  -- 単位数マスタ（公式の単位数表から取り込む。年度改定で更新される）
  code     TEXT PRIMARY KEY CHECK (code GLOB '[0-9A-Z][0-9A-Z][0-9A-Z][0-9A-Z][0-9A-Z][0-9A-Z]'),
  name     TEXT NOT NULL,
  units    INTEGER NOT NULL CHECK (units > 0),
  kind     TEXT NOT NULL DEFAULT 'base' CHECK (kind IN ('base', 'addition')),
  valid_from TEXT NOT NULL,            -- 適用開始日
  valid_to   TEXT                      -- 適用終了日（NULL=現行）
);

CREATE TABLE recipients (
  id            INTEGER PRIMARY KEY,
  cert_idx      TEXT NOT NULL UNIQUE,   -- 受給者証番号の索引値（完全一致検索・重複防止）
  cert_enc      TEXT NOT NULL,
  name_enc      TEXT NOT NULL,
  kana_enc      TEXT NOT NULL,
  kana_initial  TEXT NOT NULL,          -- フリガナの頭 1 文字（五十音での絞り込み用。これだけは平文）
  birth_enc     TEXT NOT NULL,
  municipality  TEXT NOT NULL CHECK (municipality GLOB '[0-9][0-9][0-9][0-9][0-9][0-9]'),  -- 支給決定市町村番号 6 桁
  decision_from TEXT NOT NULL,          -- 支給決定期間
  decision_to   TEXT NOT NULL,
  copay_limit_yen INTEGER NOT NULL DEFAULT 0 CHECK (copay_limit_yen >= 0),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  version       INTEGER NOT NULL DEFAULT 1,
  CHECK (decision_to >= decision_from)
);
CREATE INDEX idx_recipients_kana ON recipients (kana_initial);

CREATE TABLE service_records (  -- サービス提供の実績
  id           INTEGER PRIMARY KEY,
  recipient_id INTEGER NOT NULL REFERENCES recipients (id),
  service_date TEXT NOT NULL CHECK (service_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  code         TEXT NOT NULL REFERENCES service_codes (code),
  note         TEXT NOT NULL DEFAULT '',
  created_by   INTEGER NOT NULL REFERENCES users (id),
  voided_at    TEXT,
  UNIQUE (recipient_id, service_date, code)  -- 同じ日の同じサービスの二重登録を防ぐ
);
CREATE INDEX idx_records_month ON service_records (service_date);

CREATE TABLE billing_runs (
  id           INTEGER PRIMARY KEY,
  month        TEXT NOT NULL UNIQUE CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed')),
  unit_price_milli INTEGER NOT NULL,     -- 計算時の単価を固定（後で設定を変えても確定済みの金額は変わらない）
  copay_percent INTEGER NOT NULL,
  total_yen    INTEGER NOT NULL DEFAULT 0,
  claim_yen    INTEGER NOT NULL DEFAULT 0,
  error_count  INTEGER NOT NULL DEFAULT 0,
  warning_count INTEGER NOT NULL DEFAULT 0,
  created_by   INTEGER NOT NULL REFERENCES users (id),
  confirmed_by INTEGER REFERENCES users (id),
  confirmed_at TEXT,
  version      INTEGER NOT NULL DEFAULT 1,
  CHECK (status = 'draft' OR (confirmed_by IS NOT NULL AND confirmed_by <> created_by AND error_count = 0))  -- 確定は別の職員が、エラー 0 件で
);
CREATE TABLE billing_lines (
  id           INTEGER PRIMARY KEY,
  run_id       INTEGER NOT NULL REFERENCES billing_runs (id) ON DELETE CASCADE,
  recipient_id INTEGER NOT NULL REFERENCES recipients (id),
  service_date TEXT NOT NULL,
  code         TEXT NOT NULL,
  units        INTEGER NOT NULL,
  amount_yen   INTEGER NOT NULL,         -- 費用額（利用者ごとの合計を単位数で按分して、行の合計と一致させる）
  copay_yen    INTEGER NOT NULL,
  claim_yen    INTEGER NOT NULL
);
CREATE INDEX idx_lines_run ON billing_lines (run_id, recipient_id);
CREATE TABLE billing_issues (
  run_id       INTEGER NOT NULL REFERENCES billing_runs (id) ON DELETE CASCADE,
  recipient_id INTEGER,
  level        TEXT NOT NULL CHECK (level IN ('error', 'warning')),
  code         TEXT NOT NULL,
  message      TEXT NOT NULL
);

CREATE TABLE access_log (  -- 個人情報の閲覧・出力・取り込みの記録（誰が・いつ・何を）
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL,
  action       TEXT NOT NULL CHECK (action IN ('view', 'export', 'import', 'search')),
  recipient_id INTEGER,
  detail       TEXT,
  at           TEXT NOT NULL
);

CREATE TRIGGER billing_runs_audit_update AFTER UPDATE ON billing_runs BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('billing_runs', NEW.id, 'update', json_object('status', OLD.status, 'total_yen', OLD.total_yen), json_object('status', NEW.status, 'total_yen', NEW.total_yen, 'confirmed_by', NEW.confirmed_by), (SELECT actor FROM app_context));
END;
CREATE TRIGGER recipients_audit_update AFTER UPDATE ON recipients BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)  -- 個人情報の中身は監査ログに残さない（変わった項目名だけ）
  VALUES ('recipients', NEW.id, 'update', NULL, json_object('status', NEW.status, 'municipality', NEW.municipality, 'decision_from', NEW.decision_from, 'decision_to', NEW.decision_to, 'copay_limit_yen', NEW.copay_limit_yen), (SELECT actor FROM app_context));
END;
CREATE TRIGGER service_codes_audit_update AFTER UPDATE ON service_codes BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('service_codes', NEW.code, 'update', json_object('units', OLD.units), json_object('units', NEW.units), (SELECT actor FROM app_context));
END;
