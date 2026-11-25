import { FakeFetch } from './fakeFetch';

// テスト対象: fetch を受け取る API クライアント（再試行つき）
async function getUser(id: string, fetchFn: typeof fetch = fetch) {
  for (let i = 0; ; i++) {
    const res = await fetchFn(`https://api.example.com/users/${id}`, {
      headers: { authorization: 'Bearer test' },
    });
    if (res.status === 503 && i < 2) continue;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as { id: string; name: string };
  }
}

const ff = new FakeFetch('https://api.example.com');
ff.get('/users/:id', { status: 503 }, { times: 2 }) // 2 回は混んでいる
  .get('/users/:id', ({ params }) => Response.json({ id: params.id, name: '山田' })); // 3 回目は成功

console.log(await getUser('u1', ff.fetch)); // { id: 'u1', name: '山田' }
console.log(ff.callsTo('GET', '/users/u1').length, ff.calls[0]!.headers.authorization); // 3 Bearer test
ff.assertDone(); // 積んだ応答を全部使った

// 登録していない URL は本物へ出ずに例外: 「登録されていない呼び出し: GET https://api.example.com/orders ...」
