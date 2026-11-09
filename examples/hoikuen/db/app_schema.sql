-- 保育園の保護者・保育士向けアプリ(hoikuen)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('teacher'), ('guardian');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- クラスは年度ごと。同じ年度に同じクラス年齢のクラスは 1 つ(進級先を一意に決める)
CREATE TABLE classes (id INTEGER PRIMARY KEY, fiscal_year INTEGER NOT NULL, class_age INTEGER NOT NULL CHECK (class_age BETWEEN 0 AND 5), name TEXT NOT NULL, UNIQUE (fiscal_year, class_age), UNIQUE (fiscal_year, name));
CREATE TABLE children (id INTEGER PRIMARY KEY, name TEXT NOT NULL, birth_date TEXT NOT NULL, withdrawn_on TEXT, created_at TEXT NOT NULL);
CREATE TABLE enrollments (child_id INTEGER NOT NULL REFERENCES children (id), fiscal_year INTEGER NOT NULL, class_id INTEGER NOT NULL REFERENCES classes (id), PRIMARY KEY (child_id, fiscal_year));
CREATE TABLE guardian_children (user_id INTEGER NOT NULL REFERENCES users (id), child_id INTEGER NOT NULL REFERENCES children (id), PRIMARY KEY (user_id, child_id));
-- おたより。宛先が無い(notice_classes が空)なら園全体
CREATE TABLE notices (id INTEGER PRIMARY KEY, fiscal_year INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, publish_at TEXT NOT NULL, created_by INTEGER NOT NULL);
CREATE TABLE notice_classes (notice_id INTEGER NOT NULL REFERENCES notices (id), class_id INTEGER NOT NULL REFERENCES classes (id), PRIMARY KEY (notice_id, class_id));
CREATE TABLE notice_reads (notice_id INTEGER NOT NULL REFERENCES notices (id), user_id INTEGER NOT NULL REFERENCES users (id), read_at TEXT NOT NULL, PRIMARY KEY (notice_id, user_id));
CREATE TABLE albums (id INTEGER PRIMARY KEY, title TEXT NOT NULL, sale_from TEXT NOT NULL, sale_to TEXT NOT NULL, created_by INTEGER NOT NULL);
-- 写真は位置情報などを除いてから保存する。写っている子どもを記録し、その保護者だけが見られる
CREATE TABLE photos (id INTEGER PRIMARY KEY, album_id INTEGER NOT NULL REFERENCES albums (id), mime TEXT NOT NULL, bytes BLOB NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE photo_children (photo_id INTEGER NOT NULL REFERENCES photos (id), child_id INTEGER NOT NULL REFERENCES children (id), PRIMARY KEY (photo_id, child_id));
CREATE TABLE orders (id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, user_id INTEGER NOT NULL REFERENCES users (id), total INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE order_items (order_id INTEGER NOT NULL REFERENCES orders (id), photo_id INTEGER NOT NULL REFERENCES photos (id), size TEXT NOT NULL, unit_price INTEGER NOT NULL, qty INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 20));
