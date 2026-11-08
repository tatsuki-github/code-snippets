import { memoryAdapter, scopedRepo, TenantError, type Row } from './multiTenant';

type Customer = Row & { name: string; email: string };
const db = memoryAdapter<Customer>(); // 本番は自前の Adapter（SQL／ORM）を実装する

// リクエストごとに「認証済みユーザーの tenantId」で作る（リクエストボディの tenantId は使わない）
const acme = scopedRepo(db, 'tenant-acme', { softDelete: true });
const beta = scopedRepo(db, 'tenant-beta', { softDelete: true });

const c = await acme.create({ name: '山田商店', email: 'y@example.com' });
await beta.get(c.id).catch((e: TenantError) => console.log(e.code)); // 'not_found'（他社の ID を知っていても見えない）
await acme.update(c.id, { tenantId: 'tenant-beta' } as never).catch((e: TenantError) => console.log(e.code)); // 'tenant_override'

await acme.remove(c.id); // 論理削除
console.log((await acme.list()).length, (await acme.withDeleted()).length); // 0 1
await acme.restore(c.id);
