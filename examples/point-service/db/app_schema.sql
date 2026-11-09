-- ポイントサービス(point-service)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE members (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
-- 付与ごとのロット。expires_on の日までは使え、翌日に失効する。reference = 付与の元(注文番号)。同じ会員・同じ reference の付与は 1 回だけ
CREATE TABLE lots (id TEXT PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members (id), granted_on TEXT NOT NULL, expires_on TEXT NOT NULL, points INTEGER NOT NULL CHECK (points > 0), remaining INTEGER NOT NULL CHECK (remaining >= 0 AND remaining <= points), reference TEXT, UNIQUE (member_id, reference));
-- 台帳(追記のみ)。(member_id, kind, reference) が同じ操作の再送は同じ結果を返す。allocations = 利用で使ったロットの内訳(返品の戻しに使う)
CREATE TABLE ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL REFERENCES members (id), kind TEXT NOT NULL CHECK (kind IN ('earn', 'spend', 'reverse', 'expire')), reference TEXT NOT NULL, points INTEGER NOT NULL, allocations TEXT, on_date TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (member_id, kind, reference));
CREATE TRIGGER lots_audit_update AFTER UPDATE ON lots BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('lots', NEW.id, 'update', json_object('remaining', OLD.remaining), json_object('remaining', NEW.remaining), (SELECT actor FROM app_context));
END;
