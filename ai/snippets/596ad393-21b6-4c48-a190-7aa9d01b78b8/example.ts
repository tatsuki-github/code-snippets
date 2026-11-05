import { AppError, attempt, toErrorResponse } from './errors';

async function handler() {
  try {
    throw AppError.notFound('注文が見つかりません');
  } catch (e) {
    const { status, body } = toErrorResponse(e, { requestId: 'req_1', onUnexpected: (x) => console.error(x) });
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }
}
console.log((await handler()).status); // 404
console.log((await attempt(async () => JSON.parse('{'))).ok); // false
