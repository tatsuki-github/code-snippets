-- 動作確認用のテーブルとサンプルデータ（本番では既存の売上テーブル名・列名に合わせてクエリを修正する）
CREATE TABLE sales (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, sold_at TEXT NOT NULL, amount INTEGER NOT NULL);
CREATE INDEX idx_sales_sold_at ON sales (sold_at);
INSERT INTO sales (customer_id, sold_at, amount) VALUES
  (1, '2026-01-10', 1000), (2, '2026-01-20', 3000), (1, '2026-02-05', 2000),
  (3, '2026-02-05', 2000), (2, '2026-02-28', 500), (1, '2026-03-01', 4000);
