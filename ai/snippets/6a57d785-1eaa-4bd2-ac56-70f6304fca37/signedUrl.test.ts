import { describe, expect, it } from 'vitest';
import { signUrl, SignedUrlError, verifySignedUrl } from './signedUrl';

const keys = { current: 'k2', secrets: { k1: 'old-secret-0123456789abcdef0123456789', k2: 'new-secret-abcdef0123456789abcdef0123' } };
const T = 1_780_000_000_000;
const now = () => T;
const code = async (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: SignedUrlError) => e.code,
  );

describe('signedUrl', () => {
  it('署名して検証できる。元のクエリは残る', async () => {
    const u = await signUrl('https://files.test/d/report.pdf?download=1&lang=ja', keys, { expiresInSec: 600, now });
    const parsed = new URL(u);
    expect(parsed.searchParams.get('download')).toBe('1');
    expect(parsed.searchParams.get('kid')).toBe('k2');
    expect(await verifySignedUrl(u, keys, { now })).toEqual({ expiresAt: T / 1000 + 600, kid: 'k2' });
  });
  it('パス・クエリ・期限の書き換え、クエリの追加、別のメソッドは通らない', async () => {
    const u = await signUrl('https://files.test/d/report.pdf?download=1', keys, { expiresInSec: 600, now });
    const edit = (f: (x: URL) => void) => {
      const x = new URL(u);
      f(x);
      return x.toString();
    };
    expect(
      await code(
        verifySignedUrl(
          edit((x) => (x.pathname = '/d/salary.pdf')),
          keys,
          { now },
        ),
      ),
    ).toBe('signature');
    expect(
      await code(
        verifySignedUrl(
          edit((x) => x.searchParams.set('download', '0')),
          keys,
          { now },
        ),
      ),
    ).toBe('signature');
    expect(
      await code(
        verifySignedUrl(
          edit((x) => x.searchParams.set('extra', '1')),
          keys,
          { now },
        ),
      ),
    ).toBe('signature');
    expect(
      await code(
        verifySignedUrl(
          edit((x) => x.searchParams.set('exp', String(T / 1000 + 99999))),
          keys,
          { now },
        ),
      ),
    ).toBe('signature');
    expect(
      await code(
        verifySignedUrl(
          edit((x) => x.searchParams.append('sig', 'x')),
          keys,
          { now },
        ),
      ),
    ).toBe('signature');
    expect(await code(verifySignedUrl(u, keys, { now, method: 'DELETE' }))).toBe('signature');
    expect(
      await code(
        verifySignedUrl(
          edit((x) => x.searchParams.delete('sig')),
          keys,
          { now },
        ),
      ),
    ).toBe('missing');
  });
  it('クエリの並び順が変わっても通る（署名は並べ替えた形で）', async () => {
    const u = await signUrl('https://files.test/a?b=2&a=1', keys, { expiresInSec: 60, now });
    const x = new URL(u);
    const reordered = new URL(
      `${x.origin}${x.pathname}?${[...x.searchParams]
        .reverse()
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('&')}`,
    );
    expect(await code(verifySignedUrl(reordered.toString(), keys, { now }))).toBe('ok');
  });
  it('期限切れ', async () => {
    const u = await signUrl('https://files.test/a', keys, { expiresInSec: 60, now });
    expect(await code(verifySignedUrl(u, keys, { now: () => T + 61_000 }))).toBe('expired');
    expect(await code(verifySignedUrl(u, keys, { now: () => T + 61_000, clockSkewSec: 5 }))).toBe('ok');
  });
  it('鍵の入れ替え: 古い鍵の URL も検証でき、鍵を消せば通らない', async () => {
    const old = await signUrl('https://files.test/a', { ...keys, current: 'k1' }, { expiresInSec: 60, now });
    expect(await code(verifySignedUrl(old, keys, { now }))).toBe('ok');
    expect(await code(verifySignedUrl(old, { current: 'k2', secrets: { k2: keys.secrets.k2 } }, { now }))).toBe('key');
    const proto = new URL(old);
    proto.searchParams.set('kid', '__proto__');
    expect(await code(verifySignedUrl(proto.toString(), keys, { now }))).toBe('key');
  });
  it('束縛: 発行した利用者だけが使える。値は URL に載せない', async () => {
    const u = await signUrl('https://files.test/invoice/123.pdf', keys, { expiresInSec: 300, bind: { userId: 'u-42' }, now });
    expect(u).not.toContain('u-42');
    expect(new URL(u).searchParams.get('b')).toBe('userId');
    expect(await code(verifySignedUrl(u, keys, { now, bind: { userId: 'u-42' } }))).toBe('ok');
    expect(await code(verifySignedUrl(u, keys, { now, bind: { userId: 'u-99' } }))).toBe('signature');
    expect(await code(verifySignedUrl(u, keys, { now }))).toBe('binding');
  });
  it('長すぎる期限・短い鍵は発行しない', async () => {
    await expect(signUrl('https://files.test/a', keys, { expiresInSec: 30 * 86_400 })).rejects.toMatchObject({ code: 'too_long' });
    await expect(signUrl('https://files.test/a', keys, { expiresInSec: 0 })).rejects.toMatchObject({ code: 'too_long' });
    await expect(signUrl('https://files.test/a', { current: 'x', secrets: { x: 'short' } }, { expiresInSec: 60 })).rejects.toMatchObject({ code: 'key' });
  });
});
