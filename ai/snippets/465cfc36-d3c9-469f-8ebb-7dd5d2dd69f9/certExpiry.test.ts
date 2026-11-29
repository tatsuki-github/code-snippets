import { createServer, type Server } from 'node:net';
import { createServer as createTlsServer } from 'node:tls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CertificateError, assessCertificateExpiry, checkHosts, fetchCertificateInfo } from './certExpiry';

// テスト用の自己署名証明書（CN=localhost・SAN に localhost と 127.0.0.1・2126 年まで有効）。本番の鍵ではない
const KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgcBcbsbb5Yu/VtJBH
xFOdV4OFua2+TI+5nvvh++FG82GhRANCAASeNX2BL91RP8ou7gJ6wF1G7bwh01gx
mqsoSGqjqkdP3yuD4Cnj9sTktv8jEKt/rsLGtSrG+/kqvjHLJgxOZJhg
-----END PRIVATE KEY-----
`;
const CERT = `-----BEGIN CERTIFICATE-----
MIIBmzCCAUGgAwIBAgIUR8slVRU2DFmETdqSvIzorjXS1d4wCgYIKoZIzj0EAwIw
FDESMBAGA1UEAwwJbG9jYWxob3N0MCAXDTI2MTEyOTA3MDYxMVoYDzIxMjYxMTA1
MDcwNjExWjAUMRIwEAYDVQQDDAlsb2NhbGhvc3QwWTATBgcqhkjOPQIBBggqhkjO
PQMBBwNCAASeNX2BL91RP8ou7gJ6wF1G7bwh01gxmqsoSGqjqkdP3yuD4Cnj9sTk
tv8jEKt/rsLGtSrG+/kqvjHLJgxOZJhgo28wbTAdBgNVHQ4EFgQUIeg4h97kkxxX
yggXRkJvIWrl4BQwHwYDVR0jBBgwFoAUIeg4h97kkxxXyggXRkJvIWrl4BQwDwYD
VR0TAQH/BAUwAwEB/zAaBgNVHREEEzARgglsb2NhbGhvc3SHBH8AAAEwCgYIKoZI
zj0EAwIDSAAwRQIgPPlHYRcRhbXGSATOicFBzVG7zW+WFd23C3/NSQcNmcgCIQDV
eQaLLjdGIlZCnrKhDWc9comqGUMVcjd1I4DJYCyMRA==
-----END CERTIFICATE-----
`;

let tlsServer: ReturnType<typeof createTlsServer>;
let tlsPort = 0;
let silent: Server;
let silentPort = 0;
beforeAll(async () => {
  tlsServer = createTlsServer({ key: KEY, cert: CERT }, (s) => { s.on('error', () => {}); s.end(); });
  await new Promise<void>((r) => tlsServer.listen(0, '127.0.0.1', r));
  tlsPort = (tlsServer.address() as { port: number }).port;
  silent = createServer(() => {}); // 接続は受けるが TLS の応答をしない
  await new Promise<void>((r) => silent.listen(0, '127.0.0.1', r));
  silentPort = (silent.address() as { port: number }).port;
});
afterAll(() => { tlsServer.close(); silent.close(); });

const day = 86_400_000;
const now = new Date('2026-06-01T00:00:00Z');

describe('certExpiry', () => {
  it('期限までの日数（切り捨て）と段階: ok・warning（30 日以内）・critical（14 日以内）・expired', () => {
    const at = (days: number) => assessCertificateExpiry(new Date(now.getTime() + days * day), now);
    expect(at(90)).toMatchObject({ daysLeft: 90, level: 'ok' });
    expect(at(31).level).toBe('ok');
    expect(at(30).level).toBe('warning');
    expect(at(15).level).toBe('warning');
    expect(at(14).level).toBe('critical');
    expect(at(1).level).toBe('critical');
    expect(at(-1)).toMatchObject({ daysLeft: -1, level: 'expired' });
  });
  it('期限ちょうど・期限の直前（1 日未満）の扱い', () => {
    expect(assessCertificateExpiry(now, now)).toMatchObject({ daysLeft: 0, level: 'expired' });
    expect(assessCertificateExpiry(new Date(now.getTime() + day / 2), now)).toMatchObject({ daysLeft: 0, level: 'critical' });
  });
  it('文字列の日時も読める。しきい値は変更できる。不正な日時・しきい値は拒否する', () => {
    expect(assessCertificateExpiry('2026-07-01T00:00:00Z', now).daysLeft).toBe(30);
    expect(assessCertificateExpiry('2026-07-01T00:00:00Z', now, { warningDays: 60, criticalDays: 45 }).level).toBe('critical');
    expect(() => assessCertificateExpiry('not a date', now)).toThrow(CertificateError);
    expect(() => assessCertificateExpiry(now, now, { warningDays: 5, criticalDays: 10 })).toThrow(CertificateError);
  });
  it('TLS で接続して、証明書の期限・発行者・SAN を読む（自己署名は authorized=false だが読める）', async () => {
    const info = await fetchCertificateInfo('localhost', { port: tlsPort, address: '127.0.0.1' });
    expect(info).toMatchObject({ host: 'localhost', subject: 'localhost', issuer: 'localhost', authorized: false });
    expect(info.authorizationError).toBeTruthy();
    expect(info.san).toEqual(expect.arrayContaining(['localhost', '127.0.0.1']));
    expect(new Date(info.notAfter).getUTCFullYear()).toBe(2126);
  });
  it('複数ホストをまとめて確認する。接続できないホストは error に入れて、全体は止めない', async () => {
    const bad = await checkHosts(['localhost', 'no-such-host.invalid'], { port: 1, timeoutMs: 1500 });
    expect(bad.map((x) => x.ok)).toEqual([false, false]);
    expect(bad.map((x) => x.host)).toEqual(['localhost', 'no-such-host.invalid']);
    expect((bad[0] as { error: string }).error).toContain('localhost:1');
  });
  it('応答しないサーバーは、タイムアウトで失敗にする', async () => {
    await expect(fetchCertificateInfo('localhost', { port: silentPort, address: '127.0.0.1', timeoutMs: 200 })).rejects.toThrow('タイムアウト');
  });
  it('ホスト名・ポート・タイムアウトの形式違いは、接続前に拒否する', async () => {
    await expect(fetchCertificateInfo('bad host')).rejects.toThrow('ホスト名');
    await expect(fetchCertificateInfo('example.com', { port: 0 })).rejects.toThrow(CertificateError);
    await expect(fetchCertificateInfo('example.com', { timeoutMs: 0 })).rejects.toThrow(CertificateError);
    await expect(checkHosts(['a'], { concurrency: 0 })).rejects.toThrow(CertificateError);
  });
});
