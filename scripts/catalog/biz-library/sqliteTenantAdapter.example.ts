import { DatabaseSync } from 'node:sqlite';
import { scopedRepo, type Row } from './multiTenant';
import { sqliteTenantAdapter } from './sqliteTenantAdapter';

type Customer = Row & { name: string; email: string };
const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE customers (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, deleted_at TEXT)');

// エンティティのキー → 列名。id / tenantId / deletedAt は必須
const adapter = sqliteTenantAdapter<Customer>(db, 'customers', { id: 'id', tenantId: 'tenant_id', name: 'name', email: 'email', deletedAt: 'deleted_at' });

const acme = scopedRepo(adapter, 'tenant-acme', { softDelete: true });
const beta = scopedRepo(adapter, 'tenant-beta', { softDelete: true });
const c = await acme.create({ name: '山田商店', email: 'y@example.com' });
console.log((await beta.list()).length, (await acme.list()).length); // 0 1
await acme.remove(c.id); // deleted_at を設定(論理削除)
console.log((await acme.withDeleted()).length); // 1
