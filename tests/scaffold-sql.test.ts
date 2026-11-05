import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

// node:sqlite は実験的機能（Node 22.5+）。使えない環境ではこのファイルをスキップする。
const sqlite = (() => { try { return createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite'); } catch { return null; } })();
const read = (f: string) => readFileSync(join(__dirname, '../scripts/catalog/scaffold-library', f), 'utf8');
const open = (...files: string[]) => {
  const db = new sqlite!.DatabaseSync(':memory:');
  for (const f of files) db.exec(read(f));
  return db;
};
const fails = (fn: () => unknown, re: RegExp) => { try { fn(); } catch (e) { expect(String((e as Error).message)).toMatch(re); return; } throw new Error('should have thrown'); };
const d = sqlite ? describe : describe.skip;

d('rbac_schema.sql', () => {
  it('スキーマと使用例がそのまま実行できる', () => {
    const db = open('rbac_schema.sql');
    db.exec(read('rbac_schema.example.sql'));
    expect(db.prepare('SELECT count(*) AS n FROM sessions').get()).toEqual({ n: 0 });
  });
  it('メールは小文字のみ・有効ユーザー間で一意。退会後は同じメールで再登録できる', () => {
    const db = open('rbac_schema.sql');
    const ins = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)');
    ins.run('a@example.com', 'h');
    fails(() => ins.run('a@example.com', 'h'), /UNIQUE/);
    fails(() => ins.run('B@Example.com', 'h'), /CHECK/);
    fails(() => ins.run('no-at-sign', 'h'), /CHECK/);
    db.exec("UPDATE users SET deleted_at = '2026-01-01' WHERE email = 'a@example.com'");
    ins.run('a@example.com', 'h2');
    expect(db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 2 });
  });
  it('実効権限: ロールの合算・停止/退会ユーザーは空・ロール削除は拒否・ユーザー削除は連鎖', () => {
    const db = open('rbac_schema.sql');
    db.exec("INSERT INTO users (email, password_hash) VALUES ('m@example.com','h'), ('ad@example.com','h')");
    db.exec("INSERT INTO user_roles SELECT u.id, r.id FROM users u JOIN roles r ON (u.email='m@example.com' AND r.name='member') OR (u.email='ad@example.com' AND r.name IN ('admin','member'))");
    const perms = (email: string) => db.prepare('SELECT code FROM user_permissions WHERE user_id = (SELECT id FROM users WHERE email = ?) ORDER BY code').all(email).map((r) => (r as { code: string }).code);
    expect(perms('m@example.com')).toEqual(['post:read', 'post:write']);
    expect(perms('ad@example.com')).toEqual(['post:read', 'post:write', 'user:*']); // DISTINCT で重複しない
    db.exec("UPDATE users SET status = 'suspended' WHERE email = 'm@example.com'");
    expect(perms('m@example.com')).toEqual([]);
    fails(() => db.exec("DELETE FROM roles WHERE name = 'member'"), /FOREIGN KEY/);
    db.exec("INSERT INTO sessions (id, user_id, expires_at) VALUES ('s1', (SELECT id FROM users WHERE email='ad@example.com'), '2099-01-01')");
    db.exec("DELETE FROM users WHERE email = 'ad@example.com'");
    expect(db.prepare('SELECT count(*) AS n FROM sessions').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT count(*) AS n FROM user_roles WHERE user_id = 2').get()).toEqual({ n: 0 });
  });
  it('存在しない参照・不正な権限コードを拒否する', () => {
    const db = open('rbac_schema.sql');
    fails(() => db.exec("INSERT INTO user_roles VALUES (999, 1)"), /FOREIGN KEY/);
    fails(() => db.exec("INSERT INTO permissions (code) VALUES ('bad')"), /CHECK/);
    fails(() => db.exec("INSERT INTO roles (name) VALUES ('Bad Name')"), /CHECK/);
  });
});

d('audit_log.sql', () => {
  it('スキーマと使用例がそのまま実行できる', () => {
    const db = open('audit_log.sql');
    db.exec(read('audit_log.example.sql'));
    expect(db.prepare('SELECT count(*) AS n FROM audit_log').get()).toEqual({ n: 2 });
  });
  it('insert/update/delete を JSON で記録し、操作者を残す', () => {
    const db = open('audit_log.sql');
    db.exec("UPDATE app_context SET actor = 'user:1'");
    db.exec("INSERT INTO orders (customer, amount) VALUES ('A社', 100)");
    db.exec("UPDATE app_context SET actor = 'user:2'");
    db.exec("UPDATE orders SET amount = 200, status = 'paid' WHERE id = 1");
    db.exec('DELETE FROM orders WHERE id = 1');
    const rows = db.prepare('SELECT action, actor, old_values, new_values FROM audit_log ORDER BY id').all() as { action: string; actor: string; old_values: string | null; new_values: string | null }[];
    expect(rows.map((r) => [r.action, r.actor])).toEqual([['insert', 'user:1'], ['update', 'user:2'], ['delete', 'user:2']]);
    expect(JSON.parse(rows[1]!.old_values!)).toEqual({ customer: 'A社', amount: 100, status: 'new' });
    expect(JSON.parse(rows[1]!.new_values!)).toEqual({ customer: 'A社', amount: 200, status: 'paid' });
    expect(rows[0]!.old_values).toBeNull();
    expect(rows[2]!.new_values).toBeNull();
  });
  it('監査ログは追記専用（更新・削除は中止される）、日本語・引用符を含む値も壊れない', () => {
    const db = open('audit_log.sql');
    db.exec(`INSERT INTO orders (customer, amount) VALUES ('"山田" & ''太郎''', 1)`);
    fails(() => db.exec("UPDATE audit_log SET actor = 'x'"), /append-only/);
    fails(() => db.exec('DELETE FROM audit_log'), /append-only/);
    expect(JSON.parse((db.prepare('SELECT new_values FROM audit_log').get() as { new_values: string }).new_values).customer).toBe(`"山田" & '太郎'`);
  });
  it('ロールバックされた変更は監査ログにも残らない', () => {
    const db = open('audit_log.sql');
    db.exec('BEGIN');
    db.exec("INSERT INTO orders (customer, amount) VALUES ('x', 1)");
    db.exec('ROLLBACK');
    expect(db.prepare('SELECT count(*) AS n FROM audit_log').get()).toEqual({ n: 0 });
  });
  it('変更フィールドの抽出クエリ', () => {
    const db = open('audit_log.sql');
    db.exec("INSERT INTO orders (customer, amount) VALUES ('A', 1)");
    db.exec("UPDATE orders SET status = 'paid' WHERE id = 1");
    const changed = db.prepare("SELECT j.key AS key, j.value AS value FROM audit_log a, json_each(a.new_values) j WHERE a.action = 'update' AND j.value IS NOT json_extract(a.old_values, '$.' || j.key)").all();
    expect(changed).toEqual([{ key: 'status', value: 'paid' }]);
  });
});

d('optimistic_lock.sql', () => {
  it('スキーマと使用例がそのまま実行できる（先の更新だけが成功する）', () => {
    const db = open('optimistic_lock.sql');
    db.exec("INSERT INTO documents (title, body) VALUES ('仕様書', '初稿')");
    const upd = db.prepare('UPDATE documents SET body = ?, version = version + 1 WHERE id = 1 AND version = ? RETURNING version');
    expect(upd.all('A', 1)).toEqual([{ version: 2 }]);
    expect(upd.all('B', 1)).toEqual([]); // 競合
    expect(upd.all('C', 2)).toEqual([{ version: 3 }]);
    expect(db.prepare('SELECT body FROM documents').get()).toEqual({ body: 'C' });
  });
  it('例示ファイルが実行できる', () => {
    const db = open('optimistic_lock.sql');
    expect(() => db.exec(read('optimistic_lock.example.sql'))).not.toThrow();
  });
  it('version を進め忘れた・飛ばした更新はトリガーで拒否される', () => {
    const db = open('optimistic_lock.sql');
    db.exec("INSERT INTO documents (title) VALUES ('t')");
    fails(() => db.exec("UPDATE documents SET title = 'x'"), /version must increase/);
    fails(() => db.exec("UPDATE documents SET title = 'x', version = version + 2"), /version must increase/);
    fails(() => db.exec('INSERT INTO documents (title, version) VALUES (\'t\', 0)'), /CHECK/);
  });
});

d('billing_schema.sql', () => {
  const seed = () => {
    const db = open('billing_schema.sql');
    db.exec(read('billing_schema.example.sql'));
    return db;
  };
  it('使用例が実行でき、税率ごとの集計は端数処理が税率ごとに 1 回', () => {
    const db = seed();
    expect(db.prepare('SELECT tax_rate, subtotal_minor, tax_minor FROM invoice_totals ORDER BY tax_rate DESC').all()).toEqual([{ tax_rate: 10, subtotal_minor: 9800, tax_minor: 980 }, { tax_rate: 8, subtotal_minor: 3000, tax_minor: 240 }]);
  });
  it('有効なサブスクは顧客あたり 1 つ。解約後は新規作成できる', () => {
    const db = seed();
    const ins = "INSERT INTO subscriptions (customer_id, plan_id, status, current_period_start, current_period_end) VALUES (1, 1, 'trialing', '2026-06-01', '2026-07-01')";
    fails(() => db.exec(ins), /UNIQUE/);
    db.exec("UPDATE subscriptions SET status = 'canceled' WHERE id = 1");
    expect(() => db.exec(ins)).not.toThrow();
    fails(() => db.exec("INSERT INTO subscriptions (customer_id, plan_id, status, current_period_start, current_period_end) VALUES (1, 1, 'canceled', '2026-07-01', '2026-06-01')"), /CHECK/);
  });
  it('決済イベントは同じ event_id を 2 回処理しない（冪等）', () => {
    const db = seed();
    const ins = db.prepare("INSERT OR IGNORE INTO payment_events (provider, event_id, invoice_id, amount_minor) VALUES ('stripe', 'evt_1', 1, 100)");
    expect(ins.run().changes).toBe(1);
    expect(ins.run().changes).toBe(0);
    db.exec("INSERT INTO payment_events (provider, event_id, amount_minor) VALUES ('other', 'evt_1', 1)"); // プロバイダーが違えば別
  });
  it('金額・数量・税率・登録番号・請求状態の制約', () => {
    const db = seed();
    fails(() => db.exec("INSERT INTO invoice_lines (invoice_id, description, quantity, unit_minor, tax_rate) VALUES (1, 'x', 0, 1, 10)"), /CHECK/);
    fails(() => db.exec("INSERT INTO invoice_lines (invoice_id, description, quantity, unit_minor, tax_rate) VALUES (1, 'x', 1, 1, 5)"), /CHECK/);
    db.exec("INSERT INTO invoice_lines (invoice_id, description, quantity, unit_minor, tax_rate) VALUES (1, '値引き', 1, -500, 10)");
    fails(() => db.exec("INSERT INTO customers (email, name, invoice_reg_number) VALUES ('x@example.com', 'x', 'T123')"), /CHECK/);
    fails(() => db.exec("INSERT INTO plans (code, billing_interval, amount_minor) VALUES ('bad', 'week', 1)"), /CHECK/);
    fails(() => db.exec("INSERT INTO plans (code, billing_interval, amount_minor) VALUES ('neg', 'month', -1)"), /CHECK/);
    fails(() => db.exec("INSERT INTO invoices (number, customer_id, status) VALUES ('INV-2', 1, 'issued')"), /CHECK/); // 発行済みは発行日が必須
    fails(() => db.exec("INSERT INTO invoices (number, customer_id) VALUES ('INV-2026-0001', 1)"), /UNIQUE/);
    fails(() => db.exec('DELETE FROM customers WHERE id = 1'), /FOREIGN KEY/);
  });
  it('顧客に楽観ロック用の version 列がある（既定 1・0 以下は拒否）', () => {
    const db = seed();
    expect(db.prepare('SELECT version FROM customers WHERE id = 1').get()).toEqual({ version: 1 });
    fails(() => db.exec('UPDATE customers SET version = 0'), /CHECK/);
  });
  it('請求書を消すと明細も消える', () => {
    const db = seed();
    db.exec("DELETE FROM payment_events; DELETE FROM invoices WHERE id = 1");
    expect(db.prepare('SELECT count(*) AS n FROM invoice_lines').get()).toEqual({ n: 0 });
  });
});

d('reporting_queries.sql', () => {
  const queries = () => {
    const out: Record<string, string> = {};
    for (const block of read('reporting_queries.sql').split(/^-- name: /m).slice(1)) out[block.split('\n')[0]!.trim()] = block.slice(block.indexOf('\n') + 1);
    return out;
  };
  const db = () => open('reporting_queries.example.sql');
  it('5 つの名前付きクエリがある', () => expect(Object.keys(queries())).toEqual(['monthly_revenue_with_mom', 'running_total', 'top_customers_per_month', 'latest_sale_per_customer', 'repeat_customers']));
  it('月次売上と前月比', () => {
    expect(db().prepare(queries().monthly_revenue_with_mom!).all()).toEqual([
      { month: '2026-01', revenue: 4000, prev_revenue: null, mom_pct: null },
      { month: '2026-02', revenue: 4500, prev_revenue: 4000, mom_pct: 12.5 },
      { month: '2026-03', revenue: 4000, prev_revenue: 4500, mom_pct: -11.1 },
    ]);
  });
  it('累計', () => {
    const r = db().prepare(queries().running_total!).all() as { day: string; cumulative: number }[];
    expect(r.map((x) => x.cumulative)).toEqual([1000, 4000, 8000, 8500, 12500]) // 2/5 は 2 件（2000+2000）の合算;
    expect(r.at(-1)!.day).toBe('2026-03-01');
  });
  it('月ごとの上位 2 顧客（同額は ID 順）', () => {
    expect(db().prepare(queries().top_customers_per_month!).all()).toEqual([
      { month: '2026-01', customer_id: 2, revenue: 3000, rn: 1 }, { month: '2026-01', customer_id: 1, revenue: 1000, rn: 2 },
      { month: '2026-02', customer_id: 1, revenue: 2000, rn: 1 }, { month: '2026-02', customer_id: 3, revenue: 2000, rn: 2 },
      { month: '2026-03', customer_id: 1, revenue: 4000, rn: 1 },
    ]);
  });
  it('顧客ごとの最新 1 件・リピーター', () => {
    expect(db().prepare(queries().latest_sale_per_customer!).all()).toEqual([
      { customer_id: 1, id: 6, sold_at: '2026-03-01', amount: 4000 }, { customer_id: 2, id: 5, sold_at: '2026-02-28', amount: 500 }, { customer_id: 3, id: 4, sold_at: '2026-02-05', amount: 2000 },
    ]);
    expect(db().prepare(queries().repeat_customers!).all()).toEqual([
      { customer_id: 1, purchases: 3, first_sale: '2026-01-10', last_sale: '2026-03-01' }, { customer_id: 2, purchases: 2, first_sale: '2026-01-20', last_sale: '2026-02-28' },
    ]);
  });
  it('空のテーブルでもエラーにならない', () => {
    const e = open();
    e.exec('CREATE TABLE sales (id INTEGER PRIMARY KEY, customer_id INTEGER, sold_at TEXT, amount INTEGER)');
    for (const q of Object.values(queries())) expect(e.prepare(q).all()).toEqual([]);
  });
});
