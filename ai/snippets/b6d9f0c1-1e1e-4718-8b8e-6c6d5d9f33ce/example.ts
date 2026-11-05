import { createIdempotency, IdempotencyConflictError } from './idempotency';

const idem = createIdempotency<{ orderId: string }>();
let created = 0;
const createOrder = async () => ({ orderId: `order_${++created}` });

const a = await idem.run('key-1', 'cart:abc', createOrder);
const b = await idem.run('key-1', 'cart:abc', createOrder); // 同じ結果を返し、注文は 1 件だけ
console.log(a.orderId === b.orderId, created); // true 1

try {
  await idem.run('key-1', 'cart:DIFFERENT', createOrder);
} catch (e) {
  if (e instanceof IdempotencyConflictError) console.log(e.status); // 422
}
