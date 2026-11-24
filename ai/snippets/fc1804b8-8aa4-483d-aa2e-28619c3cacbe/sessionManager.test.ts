import { describe, expect, it } from 'vitest';
import { createSessionManager, memorySessionStore } from './sessionManager';

const setup = () => {
  let t = 1_000_000;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  const store = memorySessionStore(clock.now);
  const sm = createSessionManager({ store, now: clock.now, idleMs: 1000, absoluteMs: 5000, graceMs: 100, touchIntervalMs: 200 });
  return { sm, store, clock };
};

describe('createSessionManager', () => {
  it('推測できない ID を返し、保存先のキーには ID そのものを使わない', async () => {
    const { sm, store } = setup();
    const { id } = await sm.create('u1', { role: 'member' });
    expect(id).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await store.get(id)).toBeUndefined();
    expect((await sm.read(id))?.data).toEqual({ role: 'member' });
    expect(await sm.read('short')).toBeNull();
    expect(await sm.read(null)).toBeNull();
  });

  it('無操作の期限は touch で延び、絶対期限は延びない', async () => {
    const { sm, clock } = setup();
    const { id } = await sm.create('u1');
    for (let i = 0; i < 4; i++) {
      clock.advance(900);
      const s = await sm.read(id);
      expect(s).not.toBeNull();
      await sm.touch(id, s!);
    }
    clock.advance(1500); // 無操作 1500ms > 1000ms
    expect(await sm.read(id)).toBeNull();
    const b = await sm.create('u2');
    for (let i = 0; i < 6; i++) {
      clock.advance(900);
      const s = await sm.read(b.id);
      if (i < 5) {
        expect(s).not.toBeNull();
        await sm.touch(b.id, s!);
      } else expect(s).toBeNull(); // 5400ms > 絶対期限 5000ms
    }
  });

  it('touch は間隔より短いと保存しない', async () => {
    const { sm, clock } = setup();
    const { id } = await sm.create('u1');
    clock.advance(100);
    await sm.touch(id, (await sm.read(id))!);
    clock.advance(950); // 作成から 1050ms。touch が保存されていれば有効だが、間引かれたので無効
    expect(await sm.read(id)).toBeNull();
  });

  it('rotate で新しい ID になり、古い ID は猶予の間だけ読める。作成時刻は引き継ぐ', async () => {
    const { sm, clock } = setup();
    const a = await sm.create('u1', { role: 'member' });
    clock.advance(500);
    const b = await sm.rotate(a.id, { role: 'admin' });
    expect(b!.id).not.toBe(a.id);
    expect(b!.session).toMatchObject({ userId: 'u1', createdAt: a.session.createdAt, data: { role: 'admin' } });
    expect(await sm.read(a.id)).not.toBeNull();
    clock.advance(100);
    expect(await sm.read(a.id)).toBeNull();
    expect((await sm.read(b!.id))?.data.role).toBe('admin');
    expect(await sm.rotate('x'.repeat(43))).toBeNull();
  });

  it('利用者のセッションを今の端末以外まとめて消し、Cookie を __Host- で出す', async () => {
    const { sm } = setup();
    const a = await sm.create('u1');
    const b = await sm.create('u1');
    const c = await sm.create('u2');
    expect(await sm.destroyAllForUser('u1', b.id)).toBe(1);
    expect(await sm.read(a.id)).toBeNull();
    expect(await sm.read(b.id)).not.toBeNull();
    expect(await sm.read(c.id)).not.toBeNull();
    await sm.destroy(b.id);
    expect(await sm.read(b.id)).toBeNull();
    expect(sm.cookie(c.id, c.session)).toBe(`__Host-sid=${c.id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=5`);
    expect(sm.idFromCookieHeader(`theme=dark; __Host-sid=${c.id}; x=1`)).toBe(c.id);
    expect(sm.idFromCookieHeader('a=b')).toBeNull();
    expect(sm.clearCookie()).toContain('Max-Age=0');
  });
});
