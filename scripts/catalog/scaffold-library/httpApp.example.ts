import { createApp, HttpError, json, readJson, readJsonOptional } from './httpApp';

const app = createApp({ onError: (err) => console.error(err) });

app.get('/healthz', () => json({ ok: true }));
app.get('/users/:id', (c) => {
  if (c.params.id === '0') throw new HttpError(404, 'ユーザーが見つかりません', 'not_found');
  return json({ id: c.params.id });
});
app.post('/echo', async (c) => json(await readJson(c.req, 10_000), { status: 201 }));
// 本文なしで呼べる操作（実行・凍結・提出など）。オプションがあるときだけ本文を読む
app.post('/jobs/:id/run', async (c) => json({ id: c.params.id, options: (await readJsonOptional(c.req)) ?? {} }));

// Cloudflare Workers: export default app;（fetch メソッドを持つので、そのまま使える）
console.log((await app.fetch(new Request('http://localhost/users/42'))).status); // 200
export default app;
