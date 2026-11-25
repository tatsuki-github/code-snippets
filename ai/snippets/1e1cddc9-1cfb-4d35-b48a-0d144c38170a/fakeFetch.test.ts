import { describe, expect, it } from 'vitest';
import { FakeFetch, FakeFetchError } from './fakeFetch';

describe('FakeFetch', () => {
  it('パスの :name を取り出し、積んだ応答を順に返す', async () => {
    const ff = new FakeFetch('https://api.test');
    ff.get('/users/:id', { status: 503 }, { times: 2 }).get('/users/:id', ({ params }) => Response.json({ id: params.id }));
    const st = [];
    for (let i = 0; i < 3; i++) st.push((await ff.fetch('https://api.test/users/a%20b')).status);
    expect(st).toEqual([503, 503, 200]);
    ff.get('/users/:id', ({ params }) => Response.json(params));
    expect(await (await ff.fetch('/users/a%20b')).json()).toEqual({
      id: 'a b',
    });
    ff.assertDone();
  });
  it('json 応答は content-type をつけ、204 は本文なし', async () => {
    const ff = new FakeFetch();
    ff.post('/items', { status: 201, json: { ok: true } }).on('DELETE', '/items/1', { status: 204 });
    const r = await ff.fetch('http://localhost/items', {
      method: 'post',
      body: JSON.stringify({ name: 'x' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(r.status).toBe(201);
    expect(r.headers.get('content-type')).toBe('application/json');
    expect(await r.json()).toEqual({ ok: true });
    expect(ff.calls[0]!.json()).toEqual({ name: 'x' });
    expect(ff.calls[0]!.headers['content-type']).toBe('application/json');
    expect((await ff.fetch('/items/1', { method: 'DELETE' })).status).toBe(204);
  });
  it('登録していない呼び出しは本物へ出さず、登録済みの一覧つきで例外', async () => {
    const ff = new FakeFetch('https://api.test');
    ff.get('/a', { status: 200 });
    await expect(ff.fetch('https://api.test/b')).rejects.toThrow(/登録されていない呼び出し: GET https:\/\/api.test\/b[\s\S]*GET \/a（残り 1）/);
    await expect(ff.fetch('https://other.test/a')).rejects.toThrow(FakeFetchError); // 別の origin
    await expect(ff.fetch('https://api.test/a', { method: 'POST' })).rejects.toThrow(FakeFetchError); // 別のメソッド
  });
  it('使い切った応答は返さない。persist は何度でも', async () => {
    const ff = new FakeFetch();
    ff.get('/once', { status: 200 });
    await ff.fetch('/once');
    await expect(ff.fetch('/once')).rejects.toThrow(/残り 0/);
    ff.get('/health', { json: 'ok' }, { persist: true });
    for (let i = 0; i < 3; i++) expect(await (await ff.fetch('/health')).json()).toBe('ok');
  });
  it('クエリ文字列の条件・正規表現の名前つきグループ・Request オブジェクト', async () => {
    const ff = new FakeFetch('https://api.test');
    ff.get('/search?q=cat', { json: ['cat'] }).get('/search', { json: [] });
    expect(await (await ff.fetch('https://api.test/search?page=2&q=cat')).json()).toEqual(['cat']);
    expect(await (await ff.fetch('https://api.test/search?q=dog')).json()).toEqual([]);
    ff.on('PUT', /\/files\/(?<name>[^/]+)$/, async (req) => Response.json({ name: req.params.name, body: req.body }));
    const res = await ff.fetch(
      new Request('https://api.test/files/a.txt', {
        method: 'PUT',
        body: 'hello',
        headers: { 'x-k': '1' },
      }),
    );
    expect(await res.json()).toEqual({ name: 'a.txt', body: 'hello' });
    expect(ff.callsTo('PUT', /files/)[0]!.headers['x-k']).toBe('1');
  });
  it('接続エラー・遅延と中止', async () => {
    const ff = new FakeFetch();
    ff.networkError('GET', '/down').get('/down', { status: 200 });
    await expect(ff.fetch('/down')).rejects.toThrow(TypeError);
    expect((await ff.fetch('/down')).status).toBe(200);
    ff.get('/slow', { status: 200, delayMs: 5000 });
    const ac = new AbortController();
    const p = ff.fetch('/slow', { signal: ac.signal });
    ac.abort(new Error('timeout'));
    await expect(p).rejects.toThrow('timeout');
  });
  it('assertDone は使われなかった応答を挙げる。reset で空にする', async () => {
    const ff = new FakeFetch();
    ff.get('/a', { status: 200 }).post('/b', { status: 200 }, { times: 2 }).get('/c', { status: 200 }, { persist: true });
    await ff.fetch('/a');
    await ff.fetch('/b', { method: 'POST' });
    expect(() => ff.assertDone()).toThrow(/POST \/b[\s\S]*GET \/c/);
    ff.reset();
    expect(ff.calls).toEqual([]);
    expect(() => ff.assertDone()).not.toThrow();
  });
  it('form の本文（URLSearchParams）も文字列で記録する', async () => {
    const ff = new FakeFetch();
    ff.post('/login', { status: 200 });
    await ff.fetch('/login', {
      method: 'POST',
      body: new URLSearchParams({ user: 'a', pass: 'b c' }),
    });
    expect(ff.calls[0]!.body).toBe('user=a&pass=b+c');
  });
});
