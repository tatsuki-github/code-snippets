import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { createOutbox } from './transactionalOutbox';

const setup = (opts = {}) => {
  let t = 1_000;
  const db = new DatabaseSync(':memory:');
  const box = createOutbox(db, { now: () => t, random: () => 1, baseBackoffMs: 100, maxBackoffMs: 1000, leaseMs: 500, ...opts });
  return { db, box, at: (ms: number) => (t = ms), get t() { return t; } };
};

describe('createOutbox', () => {
  it('巻き戻したトランザクションのイベントは見えず、commit したものだけ届く', async () => {
    const { db, box } = setup();
    db.exec('BEGIN');
    box.enqueue('a', { n: 1 });
    db.exec('ROLLBACK');
    db.exec('BEGIN');
    box.enqueue('b', { n: 2 }, { id: 'e2' });
    db.exec('COMMIT');
    const got: unknown[] = [];
    expect(await box.relayOnce('r', async (e) => void got.push([e.id, e.topic, e.payload]))).toEqual({ sent: 1, retry: 0, dead: 0 });
    expect(got).toEqual([['e2', 'b', { n: 2 }]]);
    expect(box.stats()).toEqual({ pending: 0, sent: 1, dead: 0 });
    expect(() => box.enqueue('b', {}, { id: 'e2' })).toThrow(); // id は一意
  });

  it('借りている間は別のリレーに渡さず、期限が切れたら拾い直す。期限切れ後の確定は拒否', () => {
    const s = setup();
    s.box.enqueue('a', {}, { id: 'x' });
    expect(s.box.claim('r1').map((e) => e.id)).toEqual(['x']);
    expect(s.box.claim('r2')).toEqual([]);
    s.at(1_500);
    expect(s.box.claim('r2').map((e) => e.id)).toEqual(['x']);
    expect(s.box.markSent('x', 'r1')).toBe(false); // r1 は期限切れで、もう持ち主ではない
    expect(s.box.markSent('x', 'r2')).toBe(true);
  });

  it('失敗は指数バックオフ（上限あり）で再試行し、上限回数で dead。redrive で戻す', async () => {
    const s = setup({ maxAttempts: 4 });
    s.box.enqueue('a', {}, { id: 'x' });
    const fail = async () => { throw new Error('HTTP 503'); };
    const waits: number[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await s.box.relayOnce('r', fail);
      const row = s.db.prepare('SELECT available_at, status, last_error FROM outbox').get() as { available_at: number; status: string; last_error: string };
      waits.push(row.available_at - s.t);
      if (i < 3) {
        expect(r).toEqual({ sent: 0, retry: 1, dead: 0 });
        expect(await s.box.relayOnce('r', fail)).toEqual({ sent: 0, retry: 0, dead: 0 }); // 待ち時間中は借りられない
        s.at(row.available_at);
      } else {
        expect(r.dead).toBe(1);
        expect(row).toMatchObject({ status: 'dead', last_error: 'HTTP 503' });
      }
    }
    expect(waits.slice(0, 3)).toEqual([100, 200, 400]);
    expect(s.box.redrive(['nope'])).toBe(0);
    expect(s.box.redrive()).toBe(1);
    expect((await s.box.relayOnce('r', async () => {})).sent).toBe(1);
  });

  it('同じ集約は作成順。前が未送信なら後を借りない', async () => {
    const s = setup();
    s.box.enqueue('order.created', {}, { id: 'o1-a', aggregateId: 'o1' });
    s.box.enqueue('order.paid', {}, { id: 'o1-b', aggregateId: 'o1' });
    s.box.enqueue('order.created', {}, { id: 'o2-a', aggregateId: 'o2' });
    s.box.enqueue('misc', {}, { id: 'free' });
    expect(s.box.claim('r').map((e) => e.id)).toEqual(['o1-a', 'o2-a', 'free']);
    s.box.markSent('o2-a', 'r');
    s.box.markSent('free', 'r');
    s.box.markFailed('o1-a', 'r', new Error('x'));
    s.at(s.t + 10_000);
    expect(s.box.claim('r2').map((e) => e.id)).toEqual(['o1-a']); // o1-b は o1-a が終わるまで待つ
    s.box.markSent('o1-a', 'r2');
    expect(s.box.claim('r2').map((e) => e.id)).toEqual(['o1-b']);
    expect(s.box.markFailed('o1-b', 'someone-else', 'e')).toBe('not_owner');
  });

  it('送信済みの古い行を消す・遅延投入・不正な表名', () => {
    const s = setup();
    s.box.enqueue('later', {}, { id: 'd', delayMs: 1000 });
    expect(s.box.claim('r')).toEqual([]);
    s.at(s.t + 1000);
    expect(s.box.claim('r').map((e) => e.id)).toEqual(['d']);
    s.box.markSent('d', 'r');
    s.at(s.t + 5000);
    expect(s.box.purgeSent(10_000)).toBe(0);
    expect(s.box.purgeSent(1000)).toBe(1);
    expect(() => createOutbox(new DatabaseSync(':memory:'), { table: 'x y' })).toThrow(RangeError);
  });
});
