import { startMockServer } from './mockServer';

const mock = await startMockServer(); // 127.0.0.1 の空きポート
mock.on('GET', '/users', [{ status: 503, headers: { 'retry-after': '1' } }, { json: [{ id: 1 }] }]); // 1 回目は 503、2 回目以降は 200
mock.on('POST', '/slow', { delayMs: 2000, json: { ok: true } }); // タイムアウトの再現
mock.on('GET', '/flaky', { drop: true }); // 接続を切る（通信エラーの再現）
mock.on('*', /^\/echo\//, (req) => ({ json: { method: req.method, body: req.body } })); // 関数で動的に返す

const res = await fetch(`${mock.url}/users`);
console.log(res.status, mock.requests.length); // 503 1
await mock.close();
