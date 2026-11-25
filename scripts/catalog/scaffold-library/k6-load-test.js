// k6 の負荷試験: 一覧の閲覧 → 詳細 → 注文（ログイン済み）の流れを、段階的に増やした同時利用者で試す
// - しきい値（thresholds）を満たさなければ終了コード 1（CI で性能の劣化を止める）
//   p95 < 500ms・p99 < 1500ms・失敗 < 1%・注文 API の p95 < 800ms
// - 本番には向けない。ステージング・負荷試験用の環境で、事前に関係者へ連絡してから実行する
// - 実行: k6 run -e BASE_URL=https://staging.example.com -e TOKEN=... k6-load-test.js
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const TOKEN = __ENV.TOKEN || '';

const orderDuration = new Trend('order_duration', true);
const orderFailed = new Rate('order_failed');

export const options = {
  scenarios: {
    browse_and_order: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 20 }, // 慣らし
        { duration: '3m', target: 100 }, // 想定のピーク
        { duration: '2m', target: 200 }, // ピークの 2 倍（どこで崩れるか）
        { duration: '1m', target: 0 }, // 終わり
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1500'],
    // 失敗が 1% を超えたら（最初の 1 分は様子を見て）試験を打ち切る
    http_req_failed: [{ threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '1m' }],
    order_duration: ['p(95)<800'],
    order_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
  userAgent: 'k6-load-test',
};

const headers = { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) };

export default function () {
  let productId;
  group('一覧と詳細', () => {
    const list = http.get(`${BASE_URL}/api/products?limit=20`, { headers, tags: { name: 'GET /api/products' } });
    check(list, { '一覧が 200': (r) => r.status === 200 });
    const items = list.status === 200 ? list.json('items') : [];
    productId = Array.isArray(items) && items.length ? items[Math.floor(Math.random() * items.length)].id : undefined;
    if (productId) {
      const detail = http.get(`${BASE_URL}/api/products/${productId}`, { headers, tags: { name: 'GET /api/products/:id' } });
      check(detail, { '詳細が 200': (r) => r.status === 200 });
    }
  });
  sleep(1 + Math.random() * 2); // 人の操作の間隔

  // 5 人に 1 人が注文する
  if (productId && Math.random() < 0.2) {
    group('注文', () => {
      const res = http.post(`${BASE_URL}/api/orders`, JSON.stringify({ productId, quantity: 1 }), {
        headers: { ...headers, 'Idempotency-Key': `${__VU}-${__ITER}` },
        tags: { name: 'POST /api/orders' },
      });
      orderDuration.add(res.timings.duration);
      const ok = check(res, { '注文が 201': (r) => r.status === 201 });
      orderFailed.add(!ok);
    });
    sleep(1);
  }
}
