import { createApp } from './httpApp';
import { registerCrud } from './crudResource';
import { sqliteRepository } from './sqliteRepository';
import { openSqlite } from './sqliteDb';
import { v } from './validateInput';

type Menu = { id: string; version: number; name: string; priceYen: number; active: boolean };
const db = openSqlite(':memory:');
db.exec('CREATE TABLE menus (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, price_yen INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 1)');

const repo = sqliteRepository<Menu>(db, {
  table: 'menus',
  columns: { name: 'name', priceYen: 'price_yen', active: 'active' }, // エンティティのキー → 列名
  decode: (k, val) => (k === 'active' ? val === 1 : val),
  encode: (k, val) => (k === 'active' ? (val ? 1 : 0) : (val as string | number)),
  searchColumns: ['name'], // ?q=... で部分一致（filterable に 'q' を含める）
  messages: { unique: '同名のメニューがあります' },
});

const app = createApp();
registerCrud(app, '/api/menus', {
  repo, sortable: ['name', 'priceYen'], filterable: ['q', 'active'],
  createSchema: v.object({ name: v.string({ max: 100 }), priceYen: v.number({ int: true, min: 0 }), active: v.boolean().default(true) }),
  updateSchema: v.object({ name: v.string({ max: 100 }).optional(), priceYen: v.number({ int: true, min: 0 }).optional(), active: v.boolean().optional() }),
});
