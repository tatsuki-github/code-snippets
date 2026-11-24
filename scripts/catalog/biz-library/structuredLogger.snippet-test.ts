import { describe, expect, it } from 'vitest';
import { addLogContext, createLogger, sanitize, withLogContext } from './structuredLogger';

const capture = (opts = {}) => {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({ write: (l) => lines.push(JSON.parse(l)), now: () => new Date('2026-11-24T00:00:00Z'), ...opts });
  return { lines, logger };
};

describe('createLogger', () => {
  it('1 行 1 JSON で、最小レベル未満は出さない。予約項目は上書きされない', () => {
    const { lines, logger } = capture({ level: 'info', base: { service: 's' } });
    logger.debug('hidden');
    logger.info('hello', { orderId: 1, level: 'fake', msg: 'fake' });
    expect(lines).toEqual([{ service: 's', orderId: 1, time: '2026-11-24T00:00:00.000Z', level: 'info', msg: 'hello' }]);
    expect(logger.isEnabled('debug')).toBe(false);
  });

  it('child と非同期の文脈（並行するリクエストで混ざらない）', async () => {
    const { lines, logger } = capture();
    const db = logger.child({ component: 'db' });
    const req = (id: string, wait: number) =>
      withLogContext({ requestId: id }, async () => {
        await new Promise((r) => setTimeout(r, wait));
        addLogContext({ userId: `u-${id}` });
        db.info('q');
      });
    await Promise.all([req('a', 20), req('b', 5)]);
    expect(lines.map((l) => [l.requestId, l.userId, l.component])).toEqual([['b', 'u-b', 'db'], ['a', 'u-a', 'db']]);
    logger.info('outside');
    expect(lines[2]!.requestId).toBeUndefined();
    addLogContext({ ignored: true }); // 文脈の外では何もしない
  });

  it('秘密の項目を入れ子・配列・表記ゆれでも隠し、Error を分解する', () => {
    const { lines, logger } = capture({ redactKeys: ['myCustomSecret'] });
    logger.info('x', { user: { name: 'n', Password: 'p' }, headers: { Authorization: 'Bearer t', 'set-cookie': 'a' }, list: [{ api_key: 'k' }], my_custom_secret: 'z', csrfToken: 'c', tokenCount: 3 });
    expect(lines[0]).toMatchObject({ user: { name: 'n', Password: '[REDACTED]' }, headers: { Authorization: '[REDACTED]', 'set-cookie': '[REDACTED]' }, list: [{ api_key: '[REDACTED]' }], my_custom_secret: '[REDACTED]', csrfToken: '[REDACTED]', tokenCount: 3 });
    const err = Object.assign(new Error('boom', { cause: new Error('root') }), { code: 'E1', token: 'leak' });
    logger.error('failed', err);
    expect(lines[1]!.err).toMatchObject({ name: 'Error', message: 'boom', code: 'E1', token: '[REDACTED]', cause: { message: 'root' } });
    expect(JSON.stringify(lines)).not.toContain('leak');
  });
});

describe('sanitize', () => {
  it('循環参照・BigInt・関数・長い文字列・深い入れ子でも落ちない', () => {
    const a: Record<string, unknown> = { n: 1n, f: () => 1, s: 'x'.repeat(50) };
    a.self = a;
    let deep: Record<string, unknown> = {};
    const root = deep;
    for (let i = 0; i < 20; i++) deep = deep.next = {};
    expect(sanitize(a, new Set(), 10)).toEqual({ n: '1', f: undefined, s: 'xxxxxxxxxx…(40 more)', self: '[Circular]' });
    expect(JSON.stringify(sanitize(root, new Set()))).toContain('[Depth]');
    expect(sanitize(new Map([['k', 1]]), new Set())).toEqual({ k: 1 });
    expect(sanitize(new Date('2026-01-01T00:00:00Z'), new Set())).toBe('2026-01-01T00:00:00.000Z');
  });
});
