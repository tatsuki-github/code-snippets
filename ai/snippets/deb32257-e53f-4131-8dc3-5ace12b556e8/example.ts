import { runSaga } from './sagaRunner';

type Ctx = { orderId: string; reservationId?: string; paymentId?: string };

const result = await runSaga<Ctx>(
  [
    { name: '在庫の確保', run: async () => ({ reservationId: 'r-1' }), compensate: async (c) => { console.log('在庫を戻す', c.reservationId); } },
    { name: '決済', run: async () => ({ paymentId: 'p-1' }), compensate: async (c) => { console.log('返金する', c.paymentId); }, attempts: 3 },
    { name: '配送の手配', run: async () => { throw new Error('配送業者の API が停止中'); } },
  ],
  { orderId: 'o-1' },
);
console.log(result.ok, !result.ok && result.compensated); // false [ '決済', '在庫の確保' ]（逆順に取り消し）
