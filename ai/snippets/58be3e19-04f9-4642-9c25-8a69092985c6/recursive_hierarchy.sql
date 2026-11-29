-- PostgreSQL: 再帰 CTE で階層（組織図・カテゴリ・コメントのスレッド）をたどる。
-- 下位（配下）をすべて取る・上位（祖先）を取る・深さとパス付きで並べる・循環で止まる、の 4 パターン。

CREATE TABLE IF NOT EXISTS org_units (
  id        bigint PRIMARY KEY,
  parent_id bigint REFERENCES org_units (id),
  name      text NOT NULL
);

-- 1. 指定した部署の配下をすべて（深さ・パスつき。パスの並びがそのまま組織図の表示順）
WITH RECURSIVE tree AS (
  SELECT id, parent_id, name, 0 AS depth, ARRAY[id] AS path
  FROM org_units
  WHERE id = :root_id
  UNION ALL
  SELECT c.id, c.parent_id, c.name, t.depth + 1, t.path || c.id
  FROM org_units c
  JOIN tree t ON c.parent_id = t.id
  WHERE NOT c.id = ANY (t.path)          -- 循環（A→B→A）があっても無限ループしない
    AND t.depth < 20                      -- 深さの上限（データ不正の保険）
)
SELECT repeat('  ', depth) || name AS label, id, depth
FROM tree
ORDER BY path;

-- 2. 指定した部署から最上位までの祖先（パンくずリスト）
WITH RECURSIVE ancestors AS (
  SELECT id, parent_id, name, 0 AS up
  FROM org_units
  WHERE id = :leaf_id
  UNION ALL
  SELECT p.id, p.parent_id, p.name, a.up + 1
  FROM org_units p
  JOIN ancestors a ON a.parent_id = p.id
  WHERE a.up < 20
)
SELECT name FROM ancestors ORDER BY up DESC;

-- 3. 配下の人数の集計（各部署ごとに、自分と配下すべての所属人数）
--    employees(unit_id) がある前提。閉包テーブル（祖先-子孫の全組）を作ると再利用しやすい。
WITH RECURSIVE closure AS (
  SELECT id AS ancestor, id AS descendant FROM org_units
  UNION ALL
  SELECT cl.ancestor, c.id
  FROM closure cl
  JOIN org_units c ON c.parent_id = cl.descendant
)
SELECT cl.ancestor AS unit_id, count(e.*) AS headcount
FROM closure cl
LEFT JOIN employees e ON e.unit_id = cl.descendant
GROUP BY cl.ancestor;
