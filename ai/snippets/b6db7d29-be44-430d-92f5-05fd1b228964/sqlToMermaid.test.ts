import { describe, expect, it } from 'vitest';
import { parseSchema, SchemaParseError, toMarkdownSpec, toMermaidEr } from './sqlToMermaid';

const SQL = `
-- 利用者; ここの ; や ( では分けない
CREATE TABLE IF NOT EXISTS public.users (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR ( 255 ) NOT NULL UNIQUE,
  name text DEFAULT '名無し, (仮)' NOT NULL, /* 表示名
  複数行のコメント */
  balance numeric(12, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  manager_id bigint REFERENCES users ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE "order items" (
  order_id bigint NOT NULL,
  line_no int NOT NULL,
  sku text NOT NULL,
  CONSTRAINT pk_items PRIMARY KEY (order_id, line_no),
  CONSTRAINT fk_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  UNIQUE (order_id, sku),
  CHECK (line_no > 0)
);
CREATE TABLE orders (
  id bigint PRIMARY KEY,
  user_id bigint NOT NULL,
  note text
);
CREATE TABLE profiles (user_id bigint PRIMARY KEY REFERENCES users(id), bio text);
ALTER TABLE ONLY orders ADD CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES public.users(id);
COMMENT ON TABLE orders IS '受注';
COMMENT ON COLUMN public.orders.note IS '社内メモ | it''s';
CREATE INDEX idx ON orders (user_id);
`;

describe('sqlToMermaid', () => {
  const tables = parseSchema(SQL);
  const byName = Object.fromEntries(tables.map((t) => [t.name, t]));

  it('列・型・必須・既定値・主キー・一意制約を読む', () => {
    expect(tables.map((t) => t.name)).toEqual(['users', 'order items', 'orders', 'profiles']);
    expect(byName.users!.columns).toEqual([
      { name: 'id', type: 'bigserial', nullable: false, primaryKey: true, unique: false, default: null, comment: null },
      { name: 'email', type: 'varchar(255)', nullable: false, primaryKey: false, unique: true, default: null, comment: null },
      { name: 'name', type: 'text', nullable: false, primaryKey: false, unique: false, default: "'名無し, (仮)'", comment: null },
      { name: 'balance', type: 'numeric(12,2)', nullable: false, primaryKey: false, unique: false, default: '0', comment: null },
      { name: 'manager_id', type: 'bigint', nullable: true, primaryKey: false, unique: false, default: null, comment: null },
      { name: 'created_at', type: 'timestamp with time zone', nullable: false, primaryKey: false, unique: false, default: 'now()', comment: null },
    ]);
    expect(byName['order items']).toMatchObject({ primaryKey: ['order_id', 'line_no'], uniques: [['order_id', 'sku']] });
    expect(byName['order items']!.columns.map((c) => [c.name, c.primaryKey, c.nullable])).toEqual([['order_id', true, false], ['line_no', true, false], ['sku', false, false]]);
  });

  it('外部キー: 列の REFERENCES・表の FOREIGN KEY・ALTER TABLE・参照先の列の省略・定義順の逆転', () => {
    expect(byName.users!.foreignKeys).toEqual([{ columns: ['manager_id'], refTable: 'users', refColumns: ['id'], onDelete: 'SET NULL' }]);
    expect(byName['order items']!.foreignKeys).toEqual([{ columns: ['order_id'], refTable: 'orders', refColumns: ['id'], onDelete: 'CASCADE' }]);
    expect(byName.orders!.foreignKeys).toEqual([{ columns: ['user_id'], refTable: 'users', refColumns: ['id'], onDelete: null }]);
    expect(byName.orders).toMatchObject({ comment: '受注' });
    expect(byName.orders!.columns[2]!.comment).toBe("社内メモ | it's");
  });

  it('Mermaid: 関係の向きと多重度、名前の引用', () => {
    const er = toMermaidEr(tables);
    expect(er.startsWith('erDiagram\n  users {\n    bigserial id PK\n    varchar_255 email UK "NOT NULL"\n')).toBe(true);
    expect(er).toContain('    bigint manager_id FK\n');
    expect(er).toContain('  "order items" {');
    expect(er).toContain('  users |o--o{ users : "manager_id"'); // NULL 可は任意
    expect(er).toContain('  orders ||--o{ "order items" : "order_id"');
    expect(er).toContain('  users ||--o{ orders : "user_id"');
    expect(er).toContain('  users ||--o| profiles : "user_id"'); // 主キーが外部キーなら 1 対 1
    expect(er).toContain('    text note "社内メモ | it\'s"');
    expect(toMermaidEr(tables, { compact: true })).not.toContain('{\n');
    expect(toMermaidEr(parseSchema('CREATE TABLE a (id int primary key, x int references missing(id));'))).not.toContain('missing');
  });

  it('テーブル定義書: 表の区切り文字をエスケープし、キーと削除時の動作を出す', () => {
    const md = toMarkdownSpec(tables, { title: '定義書' });
    expect(md.startsWith('# 定義書\n\n| 表 | 説明 | 列数 |')).toBe(true);
    expect(md).toContain('| orders | 受注 | 3 |');
    expect(md).toContain('| 2 | user_id | bigint | ○ | FK → users(id) |  |  |');
    expect(md).toContain("| 3 | note | text |  |  |  | 社内メモ \\| it's |");
    expect(md).toContain('| 1 | id | bigserial | ○ | PK |  |  |');
    expect(md).toContain('- 一意制約: order_id, sku');
    expect(md).toContain('- order_id → orders: 削除時 CASCADE');
  });

  it('MySQL / SQLite の書き方', () => {
    const [t] = parseSchema("CREATE TABLE `t` (\n `id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '連番',\n `kind` ENUM('a','b') NOT NULL DEFAULT 'a',\n `at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n PRIMARY KEY (`id`),\n UNIQUE KEY `uq_kind` (`kind`),\n KEY `idx_at` (`at`)\n) ENGINE=InnoDB COMMENT='区分; 表';");
    expect(t).toMatchObject({ name: 't', comment: '区分; 表', primaryKey: ['id'] });
    expect(t!.columns).toEqual([
      { name: 'id', type: 'int unsigned', nullable: false, primaryKey: true, unique: false, default: null, comment: '連番' },
      { name: 'kind', type: "enum('a','b')", nullable: false, primaryKey: false, unique: true, default: "'a'", comment: null },
      { name: 'at', type: 'datetime', nullable: true, primaryKey: false, unique: false, default: 'CURRENT_TIMESTAMP', comment: null },
    ]);
    const [s] = parseSchema('create table [log] (id integer primary key autoincrement, body);');
    expect(s!.columns).toEqual([{ name: 'id', type: 'integer', nullable: false, primaryKey: true, unique: false, default: null, comment: null }, { name: 'body', type: 'unknown', nullable: true, primaryKey: false, unique: false, default: null, comment: null }]);
  });

  it('読めない入力は例外', () => {
    expect(() => parseSchema('SELECT 1;')).toThrow(SchemaParseError);
    expect(() => parseSchema('')).toThrow(SchemaParseError);
    expect(() => parseSchema('CREATE TABLE a (id int')).toThrow(/閉じていません/);
    expect(() => parseSchema('CREATE TABLE a (id int); CREATE TABLE a (id int);')).toThrow(/重複/);
  });
});
