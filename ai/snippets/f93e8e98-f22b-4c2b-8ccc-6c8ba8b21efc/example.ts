import { guardSql } from './sqlGuard';

// 「先月の取引先別の売上上位は？」に対して LLM が作った SQL
const generated = `
WITH last_month AS (
  SELECT customer_id, SUM(amount) AS total
  FROM sales.orders
  WHERE ordered_at >= date_trunc('month', now()) - interval '1 month'
    AND ordered_at < date_trunc('month', now())
  GROUP BY customer_id
)
SELECT c.name, l.total
FROM last_month l JOIN sales.customers c ON c.id = l.customer_id
ORDER BY l.total DESC;`;

const r = guardSql(generated, { allowedTables: ['sales.orders', 'sales.customers'], maxRows: 1000 });
console.log(r.ok, r.tables); // true ['sales.orders', 'sales.customers']
console.log(r.sql); // 末尾に LIMIT 1000 が付く → 読み取り専用のユーザー・タイムアウト付きで実行する

// 書き換え・時間のかかる関数・許可していない表は実行しない
console.log(guardSql('SELECT * FROM users; DROP TABLE users').errors); // ['複数の文は実行できません', '使えない語があります: DROP']
console.log(guardSql('SELECT pg_sleep(30)').errors); // ['使えない関数があります: pg_sleep']
console.log(guardSql('SELECT * FROM hr.salaries', { allowedTables: ['sales.orders'] }).errors); // ['許可されていない表です: hr.salaries']
