import { Firestore } from '@google-cloud/firestore';
import { DocumentAlreadyExistsError, FirestoreRepository, StaleDocumentError, typedConverter } from './gcpFirestoreRepository';

// ADC で認証する。データベースが (default) 以外なら databaseId を渡す。
const db = new Firestore({ projectId: process.env.GOOGLE_CLOUD_PROJECT, databaseId: process.env.FIRESTORE_DATABASE ?? '(default)', ignoreUndefinedProperties: true });

type Order = { customerId: string; total: number; status: 'new' | 'paid' | 'shipped' };
const orders = new FirestoreRepository<Order>(db, 'orders', typedConverter<Order>((d, id) => {
  if (typeof d.customerId !== 'string' || typeof d.total !== 'number') throw new TypeError(`orders/${id} の形が不正です`);
  return { customerId: d.customerId, total: d.total, status: d.status === 'paid' || d.status === 'shipped' ? d.status : 'new' };
}));

// 冪等な作成（同じ注文 ID の二重登録を防ぐ）
try { await orders.create('o-1001', { customerId: 'c-1', total: 3200, status: 'new' }); }
catch (e) { if (!(e instanceof DocumentAlreadyExistsError)) throw e; }

// 読んだ時点から変わっていなければ更新（楽観ロック）
const cur = await orders.get('o-1001');
if (cur) {
  try { await orders.update('o-1001', { status: 'paid' }, cur.updateTime); }
  catch (e) { if (e instanceof StaleDocumentError) console.log('他で更新されたので読み直してください'); else throw e; }
}

// トランザクション（mutate は再実行され得るので純粋に）
await orders.mutate('o-1001', (o) => (o && o.status === 'paid' ? { ...o, status: 'shipped' } : undefined));

// ページング（nextCursor を API の応答に返し、次のリクエストで受け取る）
const page1 = await orders.list({ orderBy: 'total', direction: 'desc', pageSize: 20 });
const page2 = page1.nextCursor ? await orders.list({ orderBy: 'total', direction: 'desc', pageSize: 20, cursor: page1.nextCursor }) : undefined;
console.log(page1.items.length, page2?.items.length);

await orders.setMany([{ id: 'o-2001', data: { customerId: 'c-2', total: 500, status: 'new' } }]);
console.log(await orders.deleteMany(['o-2001']));
await db.terminate();
