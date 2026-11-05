-- PostgreSQL: UPSERT（INSERT ... ON CONFLICT）でカウンターを原子的に加算する。
-- 競合時に行ロックを取るため、同時アクセスでも加算が失われない。

CREATE TABLE IF NOT EXISTS page_views (
  page_id    bigint      NOT NULL,
  day        date        NOT NULL,
  views      bigint      NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (page_id, day)
);

INSERT INTO page_views (page_id, day, views)
VALUES (:page_id, current_date, 1)
ON CONFLICT (page_id, day)
DO UPDATE SET views = page_views.views + EXCLUDED.views,
              updated_at = now()
RETURNING views;
