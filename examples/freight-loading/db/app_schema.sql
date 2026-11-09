-- 物流の積載計画と運賃(freight-loading)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 車両。weight は kg、volume はリットル、base_cost は 1 台あたりの基本運賃(円)
CREATE TABLE vehicles (type TEXT PRIMARY KEY, max_weight INTEGER NOT NULL, max_volume INTEGER NOT NULL, base_cost INTEGER NOT NULL);
INSERT INTO vehicles (type, max_weight, max_volume, base_cost) VALUES ('kei', 350, 2000, 8000), ('2t', 2000, 12000, 22000), ('4t', 4000, 25000, 38000);
-- 距離運賃(段階): 50km まで 40 円/km、200km まで 30 円/km、それ以上 20 円/km。fuel_surcharge_pct = 燃料サーチャージ(%)
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO settings (key, value) VALUES ('distance_tiers', '[{"upTo":50,"price":40},{"upTo":200,"price":30},{"upTo":null,"price":20}]'), ('fuel_surcharge_pct', '8');
CREATE TABLE shipments (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, consignee TEXT NOT NULL, distance_km INTEGER NOT NULL CHECK (distance_km > 0), deliver_on TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('open', 'planned')), created_at TEXT NOT NULL
);
CREATE TABLE shipment_items (shipment_id TEXT NOT NULL REFERENCES shipments (id), item_id TEXT NOT NULL, weight INTEGER NOT NULL CHECK (weight >= 0), volume INTEGER NOT NULL CHECK (volume >= 0), grp TEXT, no_mix TEXT, PRIMARY KEY (shipment_id, item_id));
CREATE TABLE plans (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, deliver_on TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('draft', 'confirmed', 'cancelled')), total INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE plan_loads (plan_id TEXT NOT NULL REFERENCES plans (id), load_no INTEGER NOT NULL, vehicle TEXT NOT NULL, weight INTEGER NOT NULL, volume INTEGER NOT NULL, freight INTEGER NOT NULL, PRIMARY KEY (plan_id, load_no));
CREATE TABLE plan_load_items (plan_id TEXT NOT NULL, load_no INTEGER NOT NULL, shipment_id TEXT NOT NULL, item_id TEXT NOT NULL, PRIMARY KEY (plan_id, shipment_id, item_id));
CREATE TRIGGER plans_audit_update AFTER UPDATE ON plans BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('plans', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
