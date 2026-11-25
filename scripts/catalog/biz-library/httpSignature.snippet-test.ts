import { describe, expect, it } from 'vitest';
import { contentDigest, importHmacKey, parseDictionary, signatureBase, signMessage, SignatureError, verifyContentDigest, verifyMessage, type Message } from './httpSignature';

// RFC 9421 付録 B.2 のテスト用リクエスト
const rfcReq = (): Message => ({
  method: 'POST',
  url: 'https://example.com/foo?param=Value&Pet=dog',
  headers: {
    Host: 'example.com',
    Date: 'Tue, 20 Apr 2021 02:07:55 GMT',
    'Content-Type': 'application/json',
    'Content-Digest': 'sha-512=:WZDPaVn/7XgHaAy8pmojAkGWoRx2UFChF41A2svX+TaPm+AbwAgBWnrIiYllu7BNNyealdVLvRwEmTHWXvJwew==:',
    'Content-Length': '18',
  },
});
const RFC_SECRET = Uint8Array.from(atob('uzvJfB4u3N0Jy4T7NZ75MDVcr8zSTInedJtkgcu46YW4XByzNJjxBdtjUkdJPBtbmHhIDi6pcl8jsasjlTMtDQ=='), (c) => c.charCodeAt(0));
const T = 1618884473;

describe('RFC 9421 / 9530 のテストベクター', () => {
  it('B.2.5 HMAC-SHA256 の署名が一致する', async () => {
    const key = await importHmacKey(RFC_SECRET);
    const s = await signMessage(rfcReq(), {
      label: 'sig-b25',
      components: ['date', '@authority', 'content-type'],
      key,
      alg: 'hmac-sha256',
      keyid: 'test-shared-secret',
      created: T,
      includeAlg: false,
    });
    expect(s['signature-input']).toBe('sig-b25=("date" "@authority" "content-type");created=1618884473;keyid="test-shared-secret"');
    expect(s.signature).toBe('sig-b25=:pxcQw6G3AjtMBQjwo8XzkZf/bws5LelbaMk5rGIGtE8=:');
  });
  it('署名の土台の形（2.5）', () => {
    expect(signatureBase(rfcReq(), ['@method', '@authority', '@path', '@query', 'content-digest'], '("@method")')).toBe(
      [
        '"@method": POST',
        '"@authority": example.com',
        '"@path": /foo',
        '"@query": ?param=Value&Pet=dog',
        '"content-digest": sha-512=:WZDPaVn/7XgHaAy8pmojAkGWoRx2UFChF41A2svX+TaPm+AbwAgBWnrIiYllu7BNNyealdVLvRwEmTHWXvJwew==:',
        '"@signature-params": ("@method")',
      ].join('\n'),
    );
  });
  it('Content-Digest（RFC 9530 の例）', async () => {
    expect(await contentDigest('{"hello": "world"}')).toBe('sha-256=:X48E9qOokqqrvdts8nOJRJN3OWDUoyWxBf7kbu9DBPE=:');
    expect(await contentDigest('{"hello": "world"}', 'sha-512')).toBe('sha-512=:WZDPaVn/7XgHaAy8pmojAkGWoRx2UFChF41A2svX+TaPm+AbwAgBWnrIiYllu7BNNyealdVLvRwEmTHWXvJwew==:');
    await expect(verifyContentDigest('sha-256=:X48E9qOokqqrvdts8nOJRJN3OWDUoyWxBf7kbu9DBPE=:, md5=:x:', '{"hello": "world"}')).resolves.toBe(true);
    await expect(verifyContentDigest('sha-256=:X48E9qOokqqrvdts8nOJRJN3OWDUoyWxBf7kbu9DBPE=:', '{"hello": "World"}')).rejects.toThrow(/一致しない/);
    await expect(verifyContentDigest('md5=:x:', 'a')).rejects.toThrow(/対応するハッシュ/);
    await expect(verifyContentDigest(null, 'a')).rejects.toThrow(SignatureError);
  });
});

describe('署名と検証', () => {
  const now = () => T * 1000 + 10_000;
  const setup = async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify'])) as CryptoKeyPair;
    const body = JSON.stringify({ amount: 1000 });
    const msg: Message = { method: 'POST', url: 'https://api.test/payments?x=1', headers: { 'content-type': 'application/json', 'content-digest': await contentDigest(body) } };
    const sig = await signMessage(msg, {
      components: ['@method', '@target-uri', 'content-type', 'content-digest'],
      key: kp.privateKey,
      alg: 'ed25519',
      keyid: 'partner-1',
      created: T,
      nonce: 'n1',
      expiresInSec: 60,
    });
    const signed: Message = { ...msg, headers: { ...msg.headers, ...sig } };
    const resolveKey = (id: string) => (id === 'partner-1' ? { key: kp.publicKey, alg: 'ed25519' as const } : null);
    return { signed, resolveKey, body, kp };
  };
  const required = ['@method', '@target-uri', 'content-digest'];

  it('Ed25519 で署名し、受け手の条件で検証する', async () => {
    const { signed, resolveKey, body } = await setup();
    const r = await verifyMessage(signed, { resolveKey, required, now });
    expect(r).toEqual({ label: 'sig1', keyid: 'partner-1', components: ['@method', '@target-uri', 'content-type', 'content-digest'], created: T });
    await expect(verifyContentDigest((signed.headers as Record<string, string>)['content-digest']!, body)).resolves.toBe(true);
  });
  it('URL・メソッド・署名した項目を変えると失敗', async () => {
    const { signed, resolveKey } = await setup();
    await expect(verifyMessage({ ...signed, url: 'https://api.test/payments?x=2' }, { resolveKey, required, now })).rejects.toThrow('署名が一致しない');
    await expect(verifyMessage({ ...signed, method: 'PUT' }, { resolveKey, required, now })).rejects.toThrow('署名が一致しない');
    await expect(
      verifyMessage({ ...signed, headers: { ...signed.headers, 'content-digest': await contentDigest('{"amount":9999}') } }, { resolveKey, required, now }),
    ).rejects.toThrow('署名が一致しない');
  });
  it('必須の項目が署名に入っていなければ拒否（送り手が選んだ項目だけを信じない）', async () => {
    const { signed, resolveKey } = await setup();
    await expect(verifyMessage(signed, { resolveKey, required: [...required, 'date'], now })).rejects.toThrow('署名に date が含まれていない');
  });
  it('古い・未来・期限切れ・知らない鍵・alg の不一致・nonce の再利用', async () => {
    const { signed, resolveKey, kp } = await setup();
    await expect(verifyMessage(signed, { resolveKey, required, now: () => (T + 400) * 1000, maxAgeSec: 3600 })).rejects.toThrow('期限切れ');
    await expect(verifyMessage(signed, { resolveKey, required, now: () => (T + 4000) * 1000, maxAgeSec: 300 })).rejects.toThrow('古い');
    await expect(verifyMessage(signed, { resolveKey, required, now: () => (T - 100) * 1000 })).rejects.toThrow('未来');
    await expect(verifyMessage(signed, { resolveKey: () => null, required, now })).rejects.toThrow('知らない keyid');
    await expect(verifyMessage(signed, { resolveKey: () => ({ key: kp.publicKey, alg: 'hmac-sha256' }), required, now })).rejects.toThrow('alg が鍵と合わない');
    const used = new Set<string>();
    const checkNonce = (k: string, n: string) => (used.has(k + n) ? false : (used.add(k + n), true));
    await verifyMessage(signed, { resolveKey, required, now, checkNonce });
    await expect(verifyMessage(signed, { resolveKey, required, now, checkNonce })).rejects.toThrow('再利用');
  });
  it('署名が無い・壊れている', async () => {
    const { signed, resolveKey } = await setup();
    await expect(verifyMessage({ ...signed, headers: {} }, { resolveKey, required, now })).rejects.toThrow('署名が無い');
    await expect(verifyMessage({ ...signed, headers: { ...signed.headers, signature: 'sig1=abc' } }, { resolveKey, required, now })).rejects.toThrow('形が不正');
    await expect(verifyMessage(signed, { resolveKey, required, now, label: 'other' })).rejects.toThrow('署名が無い');
  });
  it('ECDSA P-256 / RSA-PSS も往復できる。同じ項目の重複・改行は拒否', async () => {
    for (const [alg, gen] of [
      ['ecdsa-p256-sha256', { name: 'ECDSA', namedCurve: 'P-256' }],
      ['rsa-pss-sha512', { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-512' }],
    ] as const) {
      const kp = (await crypto.subtle.generateKey(gen, false, ['sign', 'verify'])) as CryptoKeyPair;
      const msg: Message = { method: 'GET', url: 'https://api.test/a', headers: {} };
      const sig = await signMessage(msg, { components: ['@method', '@path', '@authority'], key: kp.privateKey, alg, keyid: 'k', created: T });
      await expect(verifyMessage({ ...msg, headers: sig }, { resolveKey: () => ({ key: kp.publicKey, alg }), required: ['@path'], now })).resolves.toMatchObject({ keyid: 'k' });
    }
    expect(() => signatureBase({ method: 'GET', url: 'https://a.test/', headers: {} }, ['@path', '@PATH'], '()')).toThrow('2 回');
    expect(() => signatureBase({ method: 'GET', url: 'https://a.test/', headers: {} }, ['x-missing'], '()')).toThrow('無い');
  });
  it('辞書の簡易パーサー: 引用符の中の , と ( を区切りにしない', () => {
    const d = parseDictionary('sig1=("@method" "x");keyid="a,b(c";created=1, sig2=:YWJj:');
    expect([...d.keys()]).toEqual(['sig1', 'sig2']);
    expect(d.get('sig1')).toBe('("@method" "x");keyid="a,b(c";created=1');
  });
});
