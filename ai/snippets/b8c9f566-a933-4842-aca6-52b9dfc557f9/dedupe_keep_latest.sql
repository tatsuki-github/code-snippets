-- PostgreSQL: 重複行の整理（同じキーのうち最新の 1 行だけ残す）。
-- 先に SELECT で消える行を確認し、トランザクション内で DELETE する。ユニーク制約を足して再発を防ぐ。

CREATE TABLE IF NOT EXISTS contacts (
  id         bigserial PRIMARY KEY,
  email      text        NOT NULL,
  name       text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 1. 重複の確認（email の大文字小文字・前後の空白は同じものとして数える）
SELECT lower(btrim(email)) AS email_key, count(*) AS duplicates
FROM contacts
GROUP BY 1
HAVING count(*) > 1
ORDER BY duplicates DESC;

-- 2. 消える行を先に見る（各 email_key で updated_at が新しい 1 行を残し、同時刻なら id が大きい方）
WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY lower(btrim(email))
           ORDER BY updated_at DESC, id DESC
         ) AS rn
  FROM contacts
)
SELECT c.* FROM contacts c JOIN ranked r USING (id) WHERE r.rn > 1;

-- 3. 削除（確認後。BEGIN / COMMIT で囲み、件数が想定どおりなら COMMIT）
BEGIN;
WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY lower(btrim(email))
           ORDER BY updated_at DESC, id DESC
         ) AS rn
  FROM contacts
)
DELETE FROM contacts WHERE id IN (SELECT id FROM ranked WHERE rn > 1);
-- 件数を確認してから: COMMIT;  （想定外なら ROLLBACK;）

-- 4. 再発防止: 正規化したキーでユニークにする
CREATE UNIQUE INDEX IF NOT EXISTS contacts_email_key ON contacts (lower(btrim(email)));
