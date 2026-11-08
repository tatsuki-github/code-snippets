// Vitest の例: API を HTTP サーバーなしでテストする（tests/api.test.ts）
import { describe, expect, it } from 'vitest';
import { createApp, json } from './httpApp';
import { createTestClient, expectApiError } from './apiTestKit';

const app = createApp();
app.get('/health', () => json({ ok: true }));
app.post('/items', async (c) => {
  const body = (await c.req.json()) as { name?: string };
  if (!body.name) return json({ error: { code: 'validation_error', message: 'name は必須です' } }, { status: 422 });
  return json({ id: 1, name: body.name }, { status: 201 });
});

describe('items API', () => {
  const client = createTestClient(app);

  it('作成できる', async () => {
    const res = await client.post('/items', { name: 'りんご' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: 1, name: 'りんご' });
  });

  it('name が無ければ 422', async () => {
    expectApiError(await client.post('/items', {}), 422, 'validation_error');
  });
});

// 画像などのバイト列はそのまま送れる(Content-Type は自分で指定する)
//   await client.post('/api/photos', new Uint8Array([0xff, 0xd8, 0xff]), { 'content-type': 'image/jpeg' });
