-- 中古車情報ポータル(used-car-portal)の業務テーブル。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('dealer'), ('member');   -- admin=運営、dealer=販売店スタッフ、member=一般利用者
CREATE TABLE dealers (id TEXT PRIMARY KEY, name TEXT NOT NULL, prefecture TEXT NOT NULL, phone TEXT, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')));
CREATE TABLE dealer_staff (user_id INTEGER PRIMARY KEY REFERENCES users (id), dealer_id TEXT NOT NULL REFERENCES dealers (id));

CREATE TABLE vehicles (
  id          TEXT PRIMARY KEY,
  dealer_id   TEXT NOT NULL REFERENCES dealers (id),
  chassis_no  TEXT NOT NULL,                                -- 車台番号(同じ販売店で重複登録できない)
  maker       TEXT NOT NULL,                                -- 検索用のコード(toyota など)
  maker_name  TEXT NOT NULL, model TEXT NOT NULL,
  body        TEXT NOT NULL CHECK (body IN ('sedan', 'compact', 'suv', 'minivan', 'kei', 'sports', 'wagon', 'truck')),
  year        INTEGER NOT NULL CHECK (year BETWEEN 1960 AND 2100),
  mileage_km  INTEGER NOT NULL CHECK (mileage_km >= 0),
  color       TEXT NOT NULL, hybrid INTEGER NOT NULL DEFAULT 0, prefecture TEXT NOT NULL,
  price       INTEGER NOT NULL CHECK (price > 0),           -- 車両本体価格(税込)
  fees        INTEGER NOT NULL DEFAULT 0 CHECK (fees >= 0), -- 諸費用
  total_price INTEGER NOT NULL,                             -- 支払総額 = price + fees(検索・並べ替えに使う)
  previous_price INTEGER, price_changed_at TEXT,            -- 直前の価格と変更日(値下げ表示用)
  description TEXT NOT NULL DEFAULT '',
  search_key  TEXT NOT NULL,                                -- 検索用に正規化した文字列(かな・全角半角の違いを吸収)
  status      TEXT NOT NULL CHECK (status IN ('draft', 'published', 'sold', 'hidden')),
  views       INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL, updated_at TEXT NOT NULL, published_at TEXT,
  version     INTEGER NOT NULL DEFAULT 1,
  UNIQUE (dealer_id, chassis_no),
  CHECK (total_price = price + fees)
);
CREATE INDEX ix_vehicles_search ON vehicles (status, maker, total_price);
CREATE INDEX ix_vehicles_pub ON vehicles (status, published_at);
CREATE TABLE photos (id TEXT PRIMARY KEY, vehicle_id TEXT NOT NULL REFERENCES vehicles (id), position INTEGER NOT NULL, mime TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, data BLOB NOT NULL, UNIQUE (vehicle_id, position));  -- 小規模向け。大量なら S3 等へ
CREATE TABLE favorites (user_id INTEGER NOT NULL REFERENCES users (id), vehicle_id TEXT NOT NULL REFERENCES vehicles (id), created_at TEXT NOT NULL, PRIMARY KEY (user_id, vehicle_id));
CREATE TABLE inquiries (id TEXT PRIMARY KEY, vehicle_id TEXT NOT NULL REFERENCES vehicles (id), dealer_id TEXT NOT NULL REFERENCES dealers (id), user_id INTEGER NOT NULL REFERENCES users (id), name TEXT NOT NULL, phone TEXT, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read')), created_at TEXT NOT NULL);
CREATE INDEX ix_inquiries_dealer ON inquiries (dealer_id, status, created_at);

CREATE TRIGGER vehicles_audit_insert AFTER INSERT ON vehicles BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor) VALUES ('vehicles', NEW.id, 'insert', json_object('status', NEW.status, 'price', NEW.price, 'mileage_km', NEW.mileage_km), (SELECT actor FROM app_context));
END;
CREATE TRIGGER vehicles_audit_update AFTER UPDATE ON vehicles BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('vehicles', NEW.id, 'update', json_object('status', OLD.status, 'price', OLD.price, 'mileage_km', OLD.mileage_km), json_object('status', NEW.status, 'price', NEW.price, 'mileage_km', NEW.mileage_km), (SELECT actor FROM app_context));
END;
