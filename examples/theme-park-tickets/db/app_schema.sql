-- theme-park-tickets。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('clerk');
-- パークの設定(1 行): カレンダー(ランク)・料金表(税込)・前売割引・年間パスの利用できないランク・1 日の入場定員。JSON で持つ
CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), calendar_json TEXT NOT NULL, table_json TEXT NOT NULL, advance_json TEXT NOT NULL, blackout_json TEXT NOT NULL, default_capacity INTEGER NOT NULL CHECK (default_capacity > 0));
INSERT INTO settings (id, calendar_json, table_json, advance_json, blackout_json, default_capacity) VALUES (1,
  '{"weekdayRank":"low","weekendRank":"normal","holidayRank":"high"}',
  '{"low":{"adult":7400,"child":4400,"senior":6800,"infant":0},"normal":{"adult":7900,"child":4700,"senior":7300,"infant":0},"high":{"adult":8400,"child":5000,"senior":7800,"infant":0},"peak":{"adult":8900,"child":5300,"senior":8300,"infant":0}}',
  '[{"daysBefore":30,"pct":10},{"daysBefore":7,"pct":5}]', '["peak","high"]', 20000);
-- 日付ごとの入場定員の上書き
CREATE TABLE capacity_overrides (date TEXT PRIMARY KEY, capacity INTEGER NOT NULL CHECK (capacity >= 0));
-- 注文(入場券)。total は税込、tax はその内訳(10%)
CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, visit_date TEXT NOT NULL, purchased_on TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')), total INTEGER NOT NULL, tax INTEGER NOT NULL, refund INTEGER, created_by INTEGER NOT NULL);
CREATE TABLE order_guests (order_id INTEGER NOT NULL REFERENCES orders (id), n INTEGER NOT NULL, birth_date TEXT NOT NULL, category TEXT NOT NULL, rank TEXT NOT NULL, base INTEGER NOT NULL, discount_pct INTEGER NOT NULL, price INTEGER NOT NULL, PRIMARY KEY (order_id, n));
CREATE TABLE passes (id INTEGER PRIMARY KEY AUTOINCREMENT, holder TEXT NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT NOT NULL, CHECK (valid_to >= valid_from));
CREATE TABLE pass_entries (pass_id INTEGER NOT NULL REFERENCES passes (id), date TEXT NOT NULL, PRIMARY KEY (pass_id, date));
CREATE TRIGGER settings_audit_update AFTER UPDATE ON settings BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('settings', NEW.id, 'update', json_object('calendar', json(OLD.calendar_json), 'table', json(OLD.table_json), 'capacity', OLD.default_capacity), json_object('calendar', json(NEW.calendar_json), 'table', json(NEW.table_json), 'capacity', NEW.default_capacity), (SELECT actor FROM app_context));
END;
CREATE TRIGGER orders_audit_update AFTER UPDATE ON orders BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('orders', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status, 'refund', NEW.refund), (SELECT actor FROM app_context));
END;
