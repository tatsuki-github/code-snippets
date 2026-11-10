import { describe, expect, it, vi } from 'vitest';
import { decodeCursor, encodeCursor, pageMeta, parsePageParams, sliceWithCursor } from '../scripts/catalog/biz-library/pagination';
import { escapeLike, parseFilters, parseSort } from '../scripts/catalog/biz-library/listQuery';
import { diffObjects } from '../scripts/catalog/biz-library/auditDiff';
import { assertSafeHeader, escapeHtml, isValidEmail, normalizeEmail, renderTemplate, sendWithResend } from '../scripts/catalog/biz-library/email';
import { nextRun, parseCron } from '../scripts/catalog/biz-library/cron';
import { JobQueue } from '../scripts/catalog/biz-library/jobQueue';
import { presignUrl } from '../scripts/catalog/biz-library/s3Presign';
import { generateStorageKey, sanitizeFilename, sniffType, validateUpload } from '../scripts/catalog/biz-library/fileValidation';
import { createCheckoutSession, encodeStripeForm, hasAccess, stripeRequest, StripeError } from '../scripts/catalog/biz-library/stripeApi';
import { AppError, attempt, toErrorResponse } from '../scripts/catalog/biz-library/errors';
import { env, EnvError, loadConfig } from '../scripts/catalog/biz-library/envConfig';

describe('pagination', () => {
  it('page/limit: 既定値・クランプ・不正入力', () => {
    expect(parsePageParams({})).toEqual({ page: 1, limit: 20, offset: 0 });
    expect(parsePageParams({ page: '3', limit: '500' })).toEqual({ page: 3, limit: 100, offset: 200 });
    expect(parsePageParams({ page: 0, limit: 0 })).toEqual({ page: 1, limit: 1, offset: 0 });
    expect(parsePageParams({ limit: '10' }, { defaultLimit: 5 }).limit).toBe(10);
    for (const bad of ['abc', '-1', '1.5', '1e3', '99999999999999999999']) expect(() => parsePageParams({ page: bad })).toThrow(RangeError);
    expect(pageMeta(0, { page: 1, limit: 10 })).toMatchObject({ totalPages: 1, hasNext: false, hasPrev: false });
    expect(pageMeta(25, { page: 2, limit: 10 })).toMatchObject({ totalPages: 3, hasNext: true, hasPrev: true });
  });
  it('カーソル: 日本語を含む往復、改ざん・不正形式・型違反を拒否', () => {
    const isC = (v: unknown): v is { id: number; name: string } => typeof v === 'object' && v !== null && typeof (v as never as { id: unknown }).id === 'number';
    const c = encodeCursor({ id: 5, name: '山田😀' });
    expect(c).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(c, isC)).toEqual({ id: 5, name: '山田😀' });
    expect(decodeCursor(null, isC)).toBeNull();
    expect(decodeCursor('', isC)).toBeNull();
    expect(() => decodeCursor('***', isC)).toThrow(RangeError);
    expect(() => decodeCursor(encodeCursor({ id: 'x' }), isC)).toThrow(RangeError);
    expect(() => decodeCursor('e30', isC)).toThrow(RangeError);
    expect(() => decodeCursor('a'.repeat(2000), isC)).toThrow(RangeError);
    expect(() => decodeCursor('bm90LWpzb24', isC)).toThrow(RangeError);
  });
  it('sliceWithCursor: limit+1 件で次ページ判定', () => {
    const rows = [1, 2, 3];
    expect(sliceWithCursor(rows, 2, (n) => ({ n }))).toMatchObject({ items: [1, 2] });
    expect(sliceWithCursor(rows, 2, (n) => ({ n })).nextCursor).not.toBeNull();
    expect(sliceWithCursor(rows, 3, (n) => ({ n })).nextCursor).toBeNull();
    expect(sliceWithCursor([], 3, (n) => n).nextCursor).toBeNull();
  });
});

describe('listQuery', () => {
  it('sort: 許可リスト外の列（SQL インジェクション）を拒否', () => {
    const allowed = ['createdAt', 'name'];
    expect(parseSort('-createdAt,name', allowed)).toEqual([{ field: 'createdAt', direction: 'desc' }, { field: 'name', direction: 'asc' }]);
    expect(() => parseSort('name; DROP TABLE users', allowed)).toThrow(RangeError);
    expect(() => parseSort('-password', allowed)).toThrow(RangeError);
    expect(() => parseSort('__proto__', allowed)).toThrow(RangeError);
    expect(parseSort('', allowed, [{ field: 'name', direction: 'asc' }])).toEqual([{ field: 'name', direction: 'asc' }]);
    expect(parseSort('name,name,-name', allowed)).toHaveLength(1);
    expect(parseSort(undefined, allowed)).toEqual([]);
  });
  it('filters: 型変換と検証', () => {
    const spec = { status: { enum: ['a', 'b'] }, n: 'number', flag: 'boolean', from: 'date', q: 'string' } as const;
    expect(parseFilters({ status: 'a', n: '12.5', flag: 'true', from: '2026-02-28', q: 'x', unknown: 'y' }, spec)).toEqual({ value: { status: 'a', n: 12.5, flag: true, from: '2026-02-28', q: 'x' }, errors: [] });
    const bad = parseFilters({ status: 'z', n: 'abc', flag: 'maybe', from: '2026-02-30' }, spec);
    expect(bad.errors).toHaveLength(4);
    expect(parseFilters({ n: ' ' }, spec).errors).toEqual(['n: number expected']); // 空白のみは 0 として通さない
    expect(parseFilters({ n: 'Infinity' }, spec).errors).toHaveLength(1);
    expect(parseFilters({ q: 'x'.repeat(500) }, spec).value.q).toHaveLength(200);
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
  });
});

describe('auditDiff', () => {
  it('ネスト・配列・Date の差分、機密キーの伏せ字、無視キー', () => {
    const d = diffObjects(
      { name: 'a', role: 'viewer', profile: { tel: '1', tags: ['x'] }, when: new Date(1), passwordHash: 'old', updatedAt: 1 },
      { name: 'a', role: 'admin', profile: { tel: '2', tags: ['x', 'y'] }, when: new Date(1), passwordHash: 'new', updatedAt: 2 },
    );
    expect(d).toEqual([{ path: 'role', before: 'viewer', after: 'admin' }, { path: 'profile.tel', before: '1', after: '2' }, { path: 'profile.tags', before: ['x'], after: ['x', 'y'] }, { path: 'passwordHash', before: '[REDACTED]', after: '[REDACTED]' }]);
  });
  it('追加・削除・同一・循環参照・null/undefined', () => {
    expect(diffObjects({ a: 1 }, { a: 1 })).toEqual([]);
    expect(diffObjects({ a: 1 }, { b: 2 })).toEqual([{ path: 'a', before: 1, after: undefined }, { path: 'b', before: undefined, after: 2 }]);
    expect(diffObjects(null, { a: 1 })).toEqual([{ path: '(root)', before: null, after: { a: 1 } }]);
    const x: Record<string, unknown> = { v: 1 };
    x.self = x;
    const y: Record<string, unknown> = { v: 2 };
    y.self = y;
    expect(diffObjects(x, y).map((c) => c.path)).toContain('v');
    expect(diffObjects({ a: NaN }, { a: NaN })).toEqual([]);
    expect(diffObjects({ a: 1, b: 1, c: 1 }, { a: 2, b: 2, c: 2 }, { maxChanges: 2 })).toHaveLength(2);
  });
});

describe('email', () => {
  it('アドレス検証', () => {
    for (const ok of ['taro@example.com', 'a.b+tag@sub.example.co.jp', "o'neil@example.org", 'x@a-b.io']) expect(isValidEmail(ok), ok).toBe(true);
    for (const bad of ['', 'a', '@example.com', 'a@', 'a@b', 'a b@example.com', 'a..b@example.com', '.a@example.com', 'a.@example.com', 'a@-b.com', 'a@b..com', 'a@example.c', 'a@example.com\nBcc: x@y.com', 'a,b@example.com', '<a@example.com>', 'a@example.com;b@example.com', `${'x'.repeat(65)}@example.com`, `a@${'x'.repeat(250)}.com`]) expect(isValidEmail(bad), bad).toBe(false);
    expect(normalizeEmail('  Taro@Example.COM ')).toBe('taro@example.com');
  });
  it('ヘッダーインジェクション対策とテンプレートのエスケープ', () => {
    expect(() => assertSafeHeader('hello\r\nBcc: evil@x.com')).toThrow(/line breaks/);
    expect(assertSafeHeader('件名 OK')).toBe('件名 OK');
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
    expect(renderTemplate('Hi {{name}}!', { name: '<b>x</b>' })).toBe('Hi &lt;b&gt;x&lt;/b&gt;!');
    expect(renderTemplate('{{{html}}} {{ n }}', { html: '<b>ok</b>', n: 3 })).toBe('<b>ok</b> 3');
    expect(() => renderTemplate('{{missing}}', {})).toThrow(/missing/);
    expect(renderTemplate('{{a}}', { a: '$& $1' })).toBe('$&amp; $1');
  });
  it('Resend 送信: 正常・冪等性ヘッダー・エラー・不正な宛先/ヘッダー', async () => {
    const calls: { url: string; init: { headers: Record<string, string>; body: string } }[] = [];
    const ok = async (url: string, init: { method: string; headers: Record<string, string>; body: string }) => (calls.push({ url, init }), { ok: true, status: 200, json: async () => ({ id: 'em_1' }) });
    expect(await sendWithResend({ from: 'A <a@example.com>', to: 'b@example.com', subject: 's', text: 't' }, { apiKey: 'k', idempotencyKey: 'idem-1', fetchImpl: ok })).toEqual({ id: 'em_1' });
    expect(calls[0]!.url).toBe('https://api.resend.com/emails');
    expect(calls[0]!.init.headers).toMatchObject({ Authorization: 'Bearer k', 'Idempotency-Key': 'idem-1' });
    expect(JSON.parse(calls[0]!.init.body)).toMatchObject({ to: ['b@example.com'], subject: 's' });
    const fail = async () => ({ ok: false, status: 422, json: async () => ({ message: 'invalid from' }) });
    await expect(sendWithResend({ from: 'x', to: 'b@example.com', subject: 's', text: 't' }, { apiKey: 'k', fetchImpl: fail })).rejects.toMatchObject({ status: 422, message: 'invalid from' });
    await expect(sendWithResend({ from: 'a@example.com', to: 'bad', subject: 's', text: 't' }, { apiKey: 'k', fetchImpl: ok })).rejects.toThrow(RangeError);
    await expect(sendWithResend({ from: 'a@example.com', to: 'b@example.com', subject: 's\nBcc: x@y.com', text: 't' }, { apiKey: 'k', fetchImpl: ok })).rejects.toThrow(/line breaks/);
    await expect(sendWithResend({ from: 'a@example.com', to: 'b@example.com', subject: 's' }, { apiKey: 'k', fetchImpl: ok })).rejects.toThrow(/html or text/);
    expect(calls).toHaveLength(1);
  });
});

describe('cron', () => {
  const next = (e: string, from: string) => nextRun(e, new Date(from), { utc: true })?.toISOString() ?? null;
  it('基本の式と次回実行', () => {
    expect(next('*/15 * * * *', '2026-05-01T10:07:00Z')).toBe('2026-05-01T10:15:00.000Z');
    expect(next('*/15 * * * *', '2026-05-01T10:15:00Z')).toBe('2026-05-01T10:30:00.000Z'); // from と同時刻は含めない
    expect(next('*/15 * * * *', '2026-05-01T10:59:30Z')).toBe('2026-05-01T11:00:00.000Z');
    expect(next('0 9 * * 1-5', '2026-05-01T12:00:00Z')).toBe('2026-05-04T09:00:00.000Z'); // 金曜昼 → 月曜
    expect(next('0 9 * * 1-5', '2026-05-01T08:00:00Z')).toBe('2026-05-01T09:00:00.000Z');
    expect(next('30 2 29 2 *', '2026-01-01T00:00:00Z')).toBe('2028-02-29T02:30:00.000Z');
    expect(next('0 0 1 1 *', '2026-01-01T00:00:00Z')).toBe('2027-01-01T00:00:00.000Z');
    expect(next('0 0 31 * *', '2026-02-01T00:00:00Z')).toBe('2026-03-31T00:00:00.000Z');
    expect(next('5 4 * * sun', '2026-05-01T00:00:00Z')).toBe('2026-05-03T04:05:00.000Z');
    expect(next('0 0 * * 7', '2026-05-01T00:00:00Z')).toBe('2026-05-03T00:00:00.000Z');
  });
  it('日と曜日の両方を指定した場合は OR（標準 cron）', () => {
    expect(next('0 0 13 * 5', '2026-05-01T00:00:00Z')).toBe('2026-05-08T00:00:00.000Z'); // 13 日より先に金曜が来る
    expect(next('0 0 13 * 5', '2026-05-09T00:00:00Z')).toBe('2026-05-13T00:00:00.000Z');
  });
  it('リスト・範囲・刻み・不正な式', () => {
    expect(parseCron('0,30 8-10/2 * * *')).toMatchObject({ minute: [0, 30], hour: [8, 10] });
    expect(parseCron('1-10/3 * * * *').minute).toEqual([1, 4, 7, 10]);
    expect(parseCron('5/20 * * * *').minute).toEqual([5, 25, 45]);
    for (const bad of ['', '* * * *', '* * * * * *', '60 * * * *', '* 24 * * *', '* * 0 * *', '* * * 13 *', '*/0 * * * *', '5-1 * * * *', 'a * * * *', '* * * * 8']) expect(() => parseCron(bad), bad).toThrow(SyntaxError);
    expect(next('0 0 30 2 *', '2026-01-01T00:00:00Z')).toBeNull(); // 存在しない日付
  });
  it('不正な刻みを拒否し、Unixエポックをまたぐ分境界を保持する', () => {
    for (const bad of ['*/5/2', '*/1e1', '1-2-3', '*/9007199254740992']) {
      expect(() => parseCron(bad + ' * * * *'), bad).toThrow(SyntaxError);
    }
    expect(nextRun('* * * * *', new Date(-1), { utc: true })?.getTime()).toBe(0);
  });
});

describe('JobQueue', () => {
  it('同時実行数を守り、結果を返す', async () => {
    const q = new JobQueue(2);
    let running = 0, max = 0;
    const job = (v: number) => q.add(async () => { running++; max = Math.max(max, running); await new Promise((r) => setTimeout(r, 15)); running--; return v; });
    expect(await Promise.all([1, 2, 3, 4, 5].map(job))).toEqual([1, 2, 3, 4, 5]);
    expect(max).toBe(2);
    await q.onIdle();
    expect(q.pending).toBe(0);
  });
  it('失敗は指数バックオフで再試行し、使い切ったら reject', async () => {
    const q = new JobQueue(1, { baseDelayMs: 1, maxDelayMs: 5 });
    let n = 0;
    expect(await q.add(async () => { if (++n < 3) throw new Error('x'); return 'ok'; }, { retries: 3 })).toBe('ok');
    expect(n).toBe(3);
    let m = 0;
    await expect(q.add(async () => { m++; throw new Error('always'); }, { retries: 2 })).rejects.toThrow('always');
    expect(m).toBe(3);
  });
  it('遅延実行・close で完了を待ち新規を拒否・不正な並列数', async () => {
    const q = new JobQueue(1);
    const t0 = Date.now();
    const p = q.add(async () => Date.now() - t0, { delayMs: 30 });
    await q.close();
    expect(await p).toBeGreaterThanOrEqual(25);
    await expect(q.add(async () => 1)).rejects.toThrow(/closed/);
    expect(() => new JobQueue(0)).toThrow(RangeError);
  });
  it('再試行待ちの間も onIdle は完了しない', async () => {
    const q = new JobQueue(1, { baseDelayMs: 20, maxDelayMs: 20 });
    let n = 0;
    const p = q.add(async () => { if (++n === 1) throw new Error('x'); return n; }, { retries: 1 });
    await q.onIdle();
    expect(n).toBe(2);
    expect(await p).toBe(2);
  });
});

describe('s3Presign', () => {
  const base = { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1', bucket: 'examplebucket', key: 'test.txt', expiresInSec: 86400, now: new Date('2013-05-24T00:00:00Z') };
  it('AWS 公式ドキュメントの署名例と完全一致する', async () => {
    expect(await presignUrl(base)).toBe('https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404');
  });
  it('リージョン別ホスト・R2 風パススタイル・特殊文字キー・一時認証情報・PUT', async () => {
    expect(await presignUrl({ ...base, region: 'ap-northeast-1' })).toMatch(/^https:\/\/examplebucket\.s3\.ap-northeast-1\.amazonaws\.com\/test\.txt\?/);
    const r2 = new URL(await presignUrl({ ...base, region: 'auto', endpoint: 'https://acc.r2.cloudflarestorage.com', key: 'a b/日本語(1)!.png', method: 'PUT', sessionToken: 'tok+/=' }));
    expect(r2.host).toBe('acc.r2.cloudflarestorage.com');
    expect(r2.pathname).toBe('/examplebucket/a%20b/%E6%97%A5%E6%9C%AC%E8%AA%9E%281%29%21.png');
    expect(r2.searchParams.get('X-Amz-Security-Token')).toBe('tok+/=');
    expect(r2.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
    expect(await presignUrl({ ...base, method: 'PUT' })).not.toBe(await presignUrl(base));
  });
  it('不正な有効期限・キーを拒否', async () => {
    for (const expiresInSec of [0, -1, 604801, 1.5]) await expect(presignUrl({ ...base, expiresInSec })).rejects.toThrow(RangeError);
    for (const key of ['', '/abs', 'a/../b', '../x']) await expect(presignUrl({ ...base, key })).rejects.toThrow(RangeError);
  });
});

describe('fileValidation', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const pdf = new TextEncoder().encode('%PDF-1.7\n.........');
  const webp = Uint8Array.from([...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...new TextEncoder().encode('WEBP'), 0, 0, 0, 0]);
  const exe = new TextEncoder().encode('MZ\x90\x00\x03\x00\x00\x00\x04\x00');
  const rules = { maxBytes: 1000, allowedMimes: ['image/png', 'image/jpeg', 'application/pdf'] };
  it('マジックバイトで種別を判定する', () => {
    expect(sniffType(png)?.mime).toBe('image/png');
    expect(sniffType(jpg)?.mime).toBe('image/jpeg');
    expect(sniffType(pdf)?.mime).toBe('application/pdf');
    expect(sniffType(webp)?.mime).toBe('image/webp');
    expect(sniffType(exe)).toBeNull();
    expect(sniffType(new Uint8Array(0))).toBeNull();
  });
  it('拡張子偽装・サイズ・空・許可外を拒否', () => {
    expect(validateUpload({ name: 'a.png', size: 10, head: png }, rules)).toMatchObject({ ok: true });
    expect(validateUpload({ name: 'A.JPEG', size: 10, head: jpg }, rules)).toMatchObject({ ok: true });
    expect(validateUpload({ name: 'evil.png', size: 10, head: exe }, rules)).toEqual({ ok: false, reason: 'unknown_type' });
    expect(validateUpload({ name: 'a.pdf', size: 10, head: png }, rules)).toEqual({ ok: false, reason: 'extension_mismatch' });
    expect(validateUpload({ name: 'noext', size: 10, head: png }, rules)).toEqual({ ok: false, reason: 'extension_mismatch' });
    expect(validateUpload({ name: 'a.png', size: 1001, head: png }, rules)).toEqual({ ok: false, reason: 'too_large' });
    expect(validateUpload({ name: 'a.png', size: 0, head: png }, rules)).toEqual({ ok: false, reason: 'empty' });
    expect(validateUpload({ name: 'a.webp', size: 5, head: webp }, rules)).toEqual({ ok: false, reason: 'type_not_allowed' });
  });
  it('ファイル名の無害化と保存キー', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('C:\\Users\\x\\evil.exe')).toBe('evil.exe');
    expect(sanitizeFilename('.htaccess')).toBe('htaccess');
    expect(sanitizeFilename('a<b>:"c|d?.txt')).toBe('a_b___c_d_.txt');
    expect(sanitizeFilename('CON.txt')).toBe('_CON.txt');
    expect(sanitizeFilename('report. ')).toBe('report');
    expect(sanitizeFilename('')).toBe('file');
    expect(sanitizeFilename('\u0000\u0001')).toBe('__');
    expect(sanitizeFilename('日本語の請求書.pdf')).toBe('日本語の請求書.pdf');
    expect([...sanitizeFilename('あ'.repeat(300) + '.pdf')].length).toBeLessThanOrEqual(100);
    expect(sanitizeFilename('あ'.repeat(300) + '.pdf').endsWith('.pdf')).toBe(true);
    const k = generateStorageKey('/uploads/', 'png', new Date('2026-05-01T00:00:00Z'));
    expect(k).toMatch(/^uploads\/2026\/05\/[0-9a-f-]{36}\.png$/);
    expect(() => generateStorageKey('u', '../x')).toThrow();
    expect(generateStorageKey('u', 'png')).not.toBe(generateStorageKey('u', 'png'));
  });
});

describe('stripeApi', () => {
  it('ネストした配列/オブジェクトを Stripe 形式にエンコードする', () => {
    const q = encodeStripeForm({ mode: 'payment', line_items: [{ price: 'price_1', quantity: 2 }], metadata: { orderId: 'o 1', skip: undefined, n: null }, expand: ['a', 'b'], flag: false }).map(decodeURIComponent);
    expect(q).toEqual(['mode=payment', 'line_items[0][price]=price_1', 'line_items[0][quantity]=2', 'metadata[orderId]=o 1', 'expand[0]=a', 'expand[1]=b', 'flag=false']);
    expect(encodeStripeForm({ a: 'x&y=z' })).toEqual(['a=x%26y%3Dz']);
  });
  const mock = (status: number, body: unknown) => {
    const calls: { url: string; init: { method: string; headers: Record<string, string>; body?: string } }[] = [];
    return { calls, fetchImpl: async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => (calls.push({ url, init }), { ok: status < 400, status, headers: { get: (n: string) => (n === 'request-id' ? 'req_9' : null) }, json: async () => body }) };
  };
  it('Checkout セッション作成: ヘッダー・本文・冪等性キー', async () => {
    const m = mock(200, { id: 'cs_1', url: 'https://checkout.stripe.com/x' });
    const s = await createCheckoutSession({ apiKey: 'sk_test', mode: 'subscription', priceId: 'price_1', successUrl: 'https://a/s', cancelUrl: 'https://a/c', customerEmail: 'a@b.com', idempotencyKey: 'k1', fetchImpl: m.fetchImpl });
    expect(s.url).toContain('stripe.com');
    expect(m.calls[0]!.url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(m.calls[0]!.init.headers).toMatchObject({ Authorization: 'Bearer sk_test', 'Idempotency-Key': 'k1' });
    expect(decodeURIComponent(m.calls[0]!.init.body!)).toContain('line_items[0][price]=price_1');
    expect(decodeURIComponent(m.calls[0]!.init.body!)).toContain('customer_email=a@b.com');
  });
  it('GET はクエリへ、エラーは StripeError、不正なパスは拒否', async () => {
    const g = mock(200, { ok: 1 });
    await stripeRequest('GET', '/v1/customers', { limit: 3 }, { apiKey: 'k', fetchImpl: g.fetchImpl });
    expect(g.calls[0]!.url).toBe('https://api.stripe.com/v1/customers?limit=3');
    expect(g.calls[0]!.init.body).toBeUndefined();
    const e = mock(402, { error: { type: 'card_error', code: 'card_declined', message: 'declined' } });
    await expect(stripeRequest('POST', '/v1/charges', {}, { apiKey: 'k', fetchImpl: e.fetchImpl })).rejects.toMatchObject({ name: 'StripeError', status: 402, code: 'card_declined', requestId: 'req_9' });
    await expect(stripeRequest('POST', '/evil', {}, { apiKey: 'k', fetchImpl: e.fetchImpl })).rejects.toThrow(RangeError);
    await expect(stripeRequest('POST', '/v1/x', {}, { apiKey: 'k', fetchImpl: mock(500, 'not-json-object').fetchImpl })).rejects.toBeInstanceOf(StripeError);
  });
  it('サブスク状態の判定', () => {
    expect(hasAccess('active')).toBe(true);
    expect(hasAccess('trialing')).toBe(true);
    expect(hasAccess('past_due')).toBe(false);
    expect(hasAccess('past_due', { allowPastDue: true })).toBe(true);
    for (const s of ['canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused'] as const) expect(hasAccess(s)).toBe(false);
  });
});

describe('errors', () => {
  it('AppError は 4xx の詳細を返し、想定外・5xx は内部情報を隠す', () => {
    const r = toErrorResponse(AppError.notFound('注文が見つかりません'), { requestId: 'r1' });
    expect(r).toEqual({ status: 404, body: { error: { code: 'not_found', message: '注文が見つかりません', details: undefined, requestId: 'r1' } } });
    const spy = vi.fn();
    const secret = new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2');
    const r2 = toErrorResponse(secret, { requestId: 'r2', onUnexpected: spy });
    expect(r2.status).toBe(500);
    expect(JSON.stringify(r2.body)).not.toContain('hunter2');
    expect(spy).toHaveBeenCalledWith(secret);
    expect(toErrorResponse(new AppError('internal', 'db down: secret')).body.error.message).not.toContain('secret');
    expect(AppError.badRequest('x', { field: 'a' }).status).toBe(400);
    expect(AppError.conflict('x').status).toBe(409);
    expect(AppError.unauthorized().status).toBe(401);
  });
  it('attempt は例外を Result にする', async () => {
    expect(await attempt(async () => 1)).toEqual({ ok: true, value: 1 });
    const r = await attempt(async () => { throw 'str'; });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.message).toBe('str');
  });
});

describe('envConfig', () => {
  it('number: 小数・指数表記を受け付け、NaN・Infinity・空・文字混じりを拒否する', () => {
    const sch = { PRICE: env.number({ required: true }), RATIO: env.number({ default: 0.5 }) };
    expect(loadConfig(sch, { PRICE: '0.25', RATIO: '1e-3' })).toEqual({ PRICE: 0.25, RATIO: 0.001 });
    expect(loadConfig(sch, { PRICE: ' 3 ' }).RATIO).toBe(0.5);
    for (const bad of ['', 'NaN', 'Infinity', '1,5', '3usd', '0x10', '1e999']) expect(() => loadConfig(sch, { PRICE: bad }), bad).toThrow(EnvError);
  });
  const schema = { MODE: env.oneOf(['dev', 'prod'] as const)({ default: 'dev' }), PORT: env.int({ default: 3000 }), DB: env.url({ required: true, secret: true }), SECRET: env.string({ required: true, secret: true }), SIGNUP: env.bool({ default: true }), ORIGINS: env.list({ default: [] }) };
  it('型変換・既定値・末尾スラッシュ除去', () => {
    const c = loadConfig(schema, { DB: 'https://db.example.com///', SECRET: 's', PORT: '8080', SIGNUP: 'off', ORIGINS: 'a.com, b.com,,' });
    expect(c).toEqual({ MODE: 'dev', PORT: 8080, DB: 'https://db.example.com', SECRET: 's', SIGNUP: false, ORIGINS: ['a.com', 'b.com'] });
  });
  it('不足・不正をまとめて報告し、秘密値は含めない', () => {
    try {
      loadConfig(schema, { DB: 'not a url', PORT: '80a', MODE: 'staging', SIGNUP: 'maybe' });
      throw new Error('should throw');
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      const m = (e as EnvError).message;
      expect(m).toContain('SECRET is required');
      expect(m).toContain('PORT: integer expected');
      expect(m).toContain('MODE: one of dev|prod expected');
      expect(m).toContain('SIGNUP: boolean expected');
      expect(m).not.toContain('not a url'); // secret の値
      expect(m).toContain('(got "staging")');
      expect((e as EnvError).problems).toHaveLength(5);
    }
    expect(() => loadConfig({ A: env.string({ required: true }) }, { A: '' })).toThrow(/A is required/);
  });
});

describe('createCheckoutSession: expiresAt の範囲(Stripe は 30 分〜24 時間)', () => {
  const base = { apiKey: 'sk_test', mode: 'payment' as const, priceData: { currency: 'JPY', unitAmount: 1000, name: 'x' }, successUrl: 'https://a/s', cancelUrl: 'https://a/c', nowSec: 1_700_000_000 };
  const ok = () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'cs_1', url: 'https://c/1' }) });
  it.each([[1800, true], [1799, false], [86400, true], [86401, false], [0, false], [-10, false]])('作成から %i 秒後 → 許可=%s', async (offset, allowed) => {
    const call = () => createCheckoutSession({ ...base, expiresAt: 1_700_000_000 + offset, fetchImpl: (async () => ok()) as never });
    if (allowed) await expect(call()).resolves.toMatchObject({ id: 'cs_1' });
    else expect(call).toThrow(RangeError); // 送る前に例外(Stripe に拒否されるのを待たない)
  });
  it('未指定なら検査しない', async () => {
    await expect(createCheckoutSession({ ...base, fetchImpl: (async () => ok()) as never })).resolves.toBeDefined();
  });
});
