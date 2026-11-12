import { parseSchema, toMarkdownSpec, toMermaidEr } from './sqlToMermaid';

const sql = `
CREATE TABLE customers (
  id          bigserial PRIMARY KEY,
  name        text NOT NULL,
  email       text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE customers IS '取引先';

CREATE TABLE invoices (
  id           bigserial PRIMARY KEY,
  customer_id  bigint NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  number       text NOT NULL,
  total        numeric(12, 0) NOT NULL DEFAULT 0, -- 税込
  issued_on    date,
  UNIQUE (customer_id, number)
);
`;

const tables = parseSchema(sql);
// 設計書（Markdown）へ貼る。GitHub・多くの Markdown ビューアは mermaid のコードブロックを図として表示する
export const erDiagram = ['```mermaid', toMermaidEr(tables), '```'].join('\n');
export const spec = toMarkdownSpec(tables, { title: '請求管理 テーブル定義書' });
console.log(erDiagram);
// erDiagram
//   customers { ... }
//   customers ||--o{ invoices : "customer_id"
