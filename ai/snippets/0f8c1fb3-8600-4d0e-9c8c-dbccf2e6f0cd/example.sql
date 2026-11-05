INSERT INTO customers (email, name, invoice_reg_number) VALUES ('billing@example.com', '株式会社サンプル', 'T7000012050002');
INSERT INTO plans (code, billing_interval, amount_minor) VALUES ('pro-monthly', 'month', 9800);
INSERT INTO subscriptions (customer_id, plan_id, status, current_period_start, current_period_end)
VALUES (1, 1, 'active', '2026-05-01T00:00:00Z', '2026-06-01T00:00:00Z');

INSERT INTO invoices (number, customer_id, status, issued_at) VALUES ('INV-2026-0001', 1, 'issued', '2026-05-01T00:00:00Z');
INSERT INTO invoice_lines (invoice_id, description, quantity, unit_minor, tax_rate) VALUES (1, 'Pro プラン 5 月分', 1, 9800, 10), (1, '書籍', 2, 1500, 8);
SELECT * FROM invoice_totals WHERE invoice_id = 1;

-- Webhook の二重配信: 2 回目は UNIQUE 違反 → 処理済みとして無視する（INSERT OR IGNORE の変更行数で判定）
INSERT OR IGNORE INTO payment_events (provider, event_id, invoice_id, amount_minor) VALUES ('stripe', 'evt_123', 1, 10780);
