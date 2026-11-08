import { createHmac, createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ChatworkError, escapeChatwork, infoBlock, mention, postChatworkMessage, verifyChatworkSignature } from '../scripts/catalog/biz-library/chatwork';
import { addRecords, fetchAllRecords, flattenRecord, KintoneError, toKintoneRecord, updateRecords } from '../scripts/catalog/biz-library/kintoneApi';
import { createFreeeClient, FreeeError } from '../scripts/catalog/biz-library/freeeApi';
import { estimateSegments, sendSms, toE164Jp, TwilioError, verifyTwilioSignature } from '../scripts/catalog/biz-library/twilioSms';
import { createGoogleClient, GoogleApiError } from '../scripts/catalog/biz-library/googleApi';
import { formatCorporateNumber, isValidCorporateNumber, parseCorporateNumber, parseInvoiceNumber } from '../scripts/catalog/biz-library/invoiceNumber';
import { distanceMeters, isValidLocalGovCode, nearest, normalizeAddress, prefectureCode, prefectureName, splitPrefecture, withinRadius, withLocalGovCheckDigit } from '../scripts/catalog/biz-library/geo';

type Call = { url: string; init: { method: string; headers: Record<string, string>; body?: string } };
type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };
/** 応答を順に返す偽 fetch。応答が尽きたら最後の応答を繰り返す。 */
const fakeFetch = (replies: Reply[]) => {
  const calls: Call[] = [];
  const f = async (url: string, init: Call['init']) => {
    calls.push({ url, init });
    const r = replies[Math.min(calls.length - 1, replies.length - 1)]!;
    const status = r.status ?? 200;
    return { ok: status < 400, status, headers: { get: (n: string) => r.headers?.[n.toLowerCase()] ?? null }, text: async () => (r.body === undefined ? '' : typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) };
  };
  return { calls, f };
};

describe('chatwork', () => {
  it('タグを無効化し、メンションは数字のみ', () => {
    expect(escapeChatwork('[To:9999][info]x[/info]')).toBe('［To:9999］［info］x［/info］');
    expect(mention(123)).toBe('[To:123]');
    expect(() => mention('1]x')).toThrow();
    expect(infoBlock('[title]', '[To:1]')).toBe('[info][title]［title］[/title]［To:1］[/info]');
  });
  it('送信: フォーム形式・トークンヘッダー・固定ホスト、roomId は数字のみ', async () => {
    const r = fakeFetch([{ body: { message_id: '777' } }]);
    expect(await postChatworkMessage(55, 'こんにちは&', { token: 'T', fetchImpl: r.f })).toBe('777');
    expect(r.calls[0]!.url).toBe('https://api.chatwork.com/v2/rooms/55/messages');
    expect(r.calls[0]!.init.headers['X-ChatWorkToken']).toBe('T');
    expect(new URLSearchParams(r.calls[0]!.init.body).get('body')).toBe('こんにちは&');
    await expect(postChatworkMessage('55/../x', 'a', { token: 'T', fetchImpl: r.f })).rejects.toThrow(RangeError);
    await expect(postChatworkMessage(1, '  ', { token: 'T', fetchImpl: r.f })).rejects.toThrow(RangeError);
    await expect(postChatworkMessage(1, 'a', { token: '', fetchImpl: r.f })).rejects.toThrow(RangeError);
  });
  it('HTTP エラーは ChatworkError', async () => {
    await expect(postChatworkMessage(1, 'a', { token: 'T', fetchImpl: fakeFetch([{ status: 401, body: 'nope' }]).f })).rejects.toBeInstanceOf(ChatworkError);
  });
  it('Webhook 署名: Base64 のトークンで HMAC-SHA256、改ざん・不正入力は false', async () => {
    const token = Buffer.from('secret-key-bytes').toString('base64');
    const body = '{"webhook_event_type":"mention_to_me"}';
    const sig = createHmac('sha256', Buffer.from(token, 'base64')).update(body).digest('base64');
    expect(await verifyChatworkSignature(body, sig, token)).toBe(true);
    expect(await verifyChatworkSignature(body + ' ', sig, token)).toBe(false);
    expect(await verifyChatworkSignature(body, null, token)).toBe(false);
    expect(await verifyChatworkSignature(body, sig.slice(0, -4), token)).toBe(false);
    expect(await verifyChatworkSignature(body, sig, '!!!not base64!!!')).toBe(false);
  });
});

describe('kintoneApi', () => {
  const base = { subdomain: 'example', apiToken: 'tok' };
  it('レコードの相互変換（undefined は送らない）', () => {
    expect(flattenRecord({ a: { value: 1 }, b: { value: 'x' } })).toEqual({ a: 1, b: 'x' });
    expect(toKintoneRecord({ a: 1, b: undefined, c: null })).toEqual({ a: { value: 1 }, c: { value: null } });
  });
  it('サブドメインの検証（ホスト書き換え防止）と認証情報の必須', async () => {
    const r = fakeFetch([{ body: {} }]);
    await expect(addRecords({ subdomain: 'evil.com/x', apiToken: 't', fetchImpl: r.f }, 1, [{}])).rejects.toThrow(RangeError);
    await expect(addRecords({ subdomain: 'ok', fetchImpl: r.f }, 1, [{}])).rejects.toThrow(RangeError);
    expect(r.calls).toHaveLength(0);
  });
  it('全件取得: カーソルを作って最後まで読む。limit/offset 入りのクエリは拒否', async () => {
    const r = fakeFetch([{ body: { id: 'C1', totalCount: '3' } }, { body: { records: [{ a: { value: 1 } }, { a: { value: 2 } }], next: true } }, { body: { records: [{ a: { value: 3 } }], next: false } }]);
    const rows = await fetchAllRecords({ ...base, fetchImpl: r.f }, 12, { query: 'x = 1 order by $id asc' });
    expect(rows.map((x) => x.a!.value)).toEqual([1, 2, 3]);
    expect(r.calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      'POST https://example.cybozu.com/k/v1/records/cursor.json',
      'GET https://example.cybozu.com/k/v1/records/cursor.json?id=C1',
      'GET https://example.cybozu.com/k/v1/records/cursor.json?id=C1',
    ]);
    expect(r.calls[0]!.init.headers['X-Cybozu-API-Token']).toBe('tok');
    await expect(fetchAllRecords({ ...base, fetchImpl: r.f }, 1, { query: 'a = 1 limit 10' })).rejects.toThrow(RangeError);
  });
  it('取得の途中で失敗したらカーソルを削除する', async () => {
    const r = fakeFetch([{ body: { id: 'C9', totalCount: '1' } }, { status: 500, body: { code: 'GAIA_X', message: 'boom' } }, { body: {} }]);
    await expect(fetchAllRecords({ ...base, fetchImpl: r.f }, 1)).rejects.toMatchObject({ name: 'KintoneError', status: 500, code: 'GAIA_X' });
    expect(r.calls[2]!.init.method).toBe('DELETE');
    expect(JSON.parse(r.calls[2]!.init.body!)).toEqual({ id: 'C9' });
  });
  it('登録・更新は 100 件ずつに分割、ゲストスペースと basic 認証', async () => {
    const r = fakeFetch([{ body: { ids: ['1'] } }]);
    const ids = await addRecords({ ...base, guestSpaceId: 7, fetchImpl: r.f }, 3, Array.from({ length: 250 }, () => ({})));
    expect(r.calls).toHaveLength(3);
    expect(r.calls.map((c) => JSON.parse(c.init.body!).records.length)).toEqual([100, 100, 50]);
    expect(r.calls[0]!.url).toBe('https://example.cybozu.com/k/guest/7/v1/records.json');
    expect(ids).toHaveLength(3);
    const u = fakeFetch([{ body: {} }]);
    await updateRecords({ subdomain: 'example', basic: { user: 'u', password: 'p' }, fetchImpl: u.f }, 3, Array.from({ length: 101 }, (_, i) => ({ id: i + 1, record: {} })));
    expect(u.calls).toHaveLength(2);
    expect(u.calls[0]!.init.method).toBe('PUT');
    expect(u.calls[0]!.init.headers['X-Cybozu-Authorization']).toBe(btoa('u:p'));
    await expect(addRecords({ ...base, fetchImpl: fakeFetch([{ status: 403, body: 'forbidden' }]).f }, 1, [{}])).rejects.toBeInstanceOf(KintoneError);
  });
});

describe('freeeApi', () => {
  const mk = (replies: Reply[], extra: { sleeps?: number[] } = {}) => {
    const r = fakeFetch(replies);
    let tokens = { accessToken: 'old', refreshToken: 'r1' };
    const saved: unknown[] = [];
    const client = createFreeeClient({
      clientId: 'id', clientSecret: 'sec', loadTokens: async () => tokens, saveTokens: async (t) => { tokens = t as typeof tokens; saved.push(t); },
      fetchImpl: r.f, sleep: async (ms) => void extra.sleeps?.push(ms),
    });
    return { r, client, saved };
  };
  it('パスの検証（任意の URL や上位ディレクトリへ送らない）', async () => {
    const { client, r } = mk([{ body: {} }]);
    for (const p of ['/evil', 'https://evil.example/api/1/x', '/api/1/../../x', '/api/1//x']) await expect(client.request('GET', p)).rejects.toThrow(RangeError);
    expect(r.calls).toHaveLength(0);
  });
  it('401 で 1 回だけ更新して再実行し、新しいトークンを保存する', async () => {
    const { client, r, saved } = mk([{ status: 401 }, { body: { access_token: 'new', refresh_token: 'r2', expires_in: 3600 } }, { body: { ok: 1 } }]);
    expect(await client.request('GET', '/api/1/companies')).toEqual({ ok: 1 });
    expect(r.calls[0]!.init.headers.Authorization).toBe('Bearer old');
    expect(r.calls[2]!.init.headers.Authorization).toBe('Bearer new');
    expect(saved).toHaveLength(1);
    expect(new URLSearchParams(r.calls[1]!.init.body).get('refresh_token')).toBe('r1');
  });
  it('同時に複数のリクエストが 401 になっても更新は 1 回', async () => {
    let n = 0;
    const calls: Call[] = [];
    let tokens = { accessToken: 'old', refreshToken: 'r1' };
    let refreshCount = 0;
    const f = async (url: string, init: Call['init']) => {
      calls.push({ url, init });
      if (url.includes('/public_api/token')) { refreshCount++; await new Promise((r) => setTimeout(r, 10)); return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ access_token: 'new', refresh_token: 'r2' }) }; }
      n++;
      const ok = init.headers.Authorization === 'Bearer new';
      return { ok, status: ok ? 200 : 401, headers: { get: () => null }, text: async () => '{}' };
    };
    const client = createFreeeClient({ clientId: 'i', clientSecret: 's', loadTokens: async () => tokens, saveTokens: async (t) => { tokens = t as typeof tokens; }, fetchImpl: f });
    await Promise.all([client.request('GET', '/api/1/a'), client.request('GET', '/api/1/b'), client.request('GET', '/api/1/c')]);
    expect(refreshCount).toBe(1);
    expect(n).toBeGreaterThanOrEqual(6);
  });
  it('更新後も 401 ならエラー（無限に更新しない）', async () => {
    const { client, r } = mk([{ status: 401 }, { body: { access_token: 'n', refresh_token: 'r' } }, { status: 401, body: 'still' }]);
    await expect(client.request('GET', '/api/1/x')).rejects.toBeInstanceOf(FreeeError);
    expect(r.calls).toHaveLength(3);
  });
  it('429 は retry-after に従い再試行、上限で失敗', async () => {
    const sleeps: number[] = [];
    const ok = mk([{ status: 429, headers: { 'retry-after': '2' } }, { body: { a: 1 } }], { sleeps });
    expect(await ok.client.request('GET', '/api/1/x')).toEqual({ a: 1 });
    expect(sleeps).toEqual([2000]);
    const ng = mk([{ status: 429 }]);
    await expect(ng.client.request('GET', '/api/1/x')).rejects.toBeInstanceOf(FreeeError);
  });
  it('listAll: 100 件ずつ取得し、最後のページで止まる。クエリは付与', async () => {
    const page = (n: number) => ({ body: { deals: Array.from({ length: n }, (_, i) => ({ id: i })) } });
    const { client, r } = mk([page(100), page(30)]);
    expect((await client.listAll('/api/1/deals', 'deals', { company_id: 5 })).length).toBe(130);
    expect(r.calls[1]!.url).toContain('offset=100');
    expect(r.calls[0]!.url).toContain('company_id=5');
    const capped = mk([page(100)]);
    expect((await capped.client.listAll('/api/1/deals', 'deals', {}, 150)).length).toBe(150);
  });
});

describe('twilioSms', () => {
  it('E.164 変換', () => {
    expect(toE164Jp('090-1234-5678')).toBe('+819012345678');
    expect(toE164Jp('０９０１２３４５６７８')).toBe('+819012345678');
    expect(toE164Jp('+81 90 1234 5678')).toBe('+819012345678');
    expect(toE164Jp('03-1234-5678')).toBe('+81312345678');
    expect(toE164Jp('12345')).toBeNull();
    expect(toE164Jp('abc')).toBeNull();
    expect(toE164Jp('0090123456789')).toBeNull();
  });
  it('分割数: 日本語は 70/67 文字、ASCII は 160/153', () => {
    expect(estimateSegments('')).toEqual({ encoding: 'GSM-7', length: 0, segments: 0 });
    expect(estimateSegments('あ'.repeat(70))).toMatchObject({ encoding: 'UCS-2', segments: 1 });
    expect(estimateSegments('あ'.repeat(71)).segments).toBe(2);
    expect(estimateSegments('あ'.repeat(135)).segments).toBe(3);
    expect(estimateSegments('a'.repeat(160)).segments).toBe(1);
    expect(estimateSegments('a'.repeat(161)).segments).toBe(2);
    expect(estimateSegments('😀'.repeat(70)).segments).toBe(1); // サロゲートペアは 1 文字として数える（概算）
  });
  const o = { accountSid: `AC${'a'.repeat(32)}`, authToken: 'tok', from: '+15005550006' };
  it('送信: Basic 認証・固定ホスト・フォーム。宛先／本文／長さの検証', async () => {
    const r = fakeFetch([{ body: { sid: 'SM1' } }]);
    expect(await sendSms('+819012345678', '確認コード 123456', { ...o, fetchImpl: r.f })).toEqual({ sid: 'SM1', segments: 1 });
    expect(r.calls[0]!.url).toBe(`https://api.twilio.com/2010-04-01/Accounts/${o.accountSid}/Messages.json`);
    expect(r.calls[0]!.init.headers.Authorization).toBe(`Basic ${btoa(`${o.accountSid}:tok`)}`);
    const form = new URLSearchParams(r.calls[0]!.init.body);
    expect([form.get('To'), form.get('From')]).toEqual(['+819012345678', '+15005550006']);
    await expect(sendSms('09012345678', 'x', { ...o, fetchImpl: r.f })).rejects.toThrow(RangeError);
    await expect(sendSms('+819012345678', '', { ...o, fetchImpl: r.f })).rejects.toThrow(RangeError);
    await expect(sendSms('+819012345678', 'あ'.repeat(300), { ...o, fetchImpl: r.f })).rejects.toThrow(/too long/);
    await expect(sendSms('+819012345678', 'x', { accountSid: '../x', authToken: 't', from: '+1', fetchImpl: r.f })).rejects.toThrow(RangeError);
    await expect(sendSms('+819012345678', 'x', { accountSid: o.accountSid, authToken: 't', fetchImpl: r.f })).rejects.toThrow(RangeError);
    expect(r.calls).toHaveLength(1);
  });
  it('API エラーは TwilioError（コード付き）', async () => {
    await expect(sendSms('+819012345678', 'x', { ...o, fetchImpl: fakeFetch([{ status: 400, body: { code: 21211, message: 'bad' } }]).f })).rejects.toMatchObject({ name: 'TwilioError', code: 21211, status: 400 });
    expect(TwilioError).toBeDefined();
  });
  it('署名検証: URL + 並べ替えた項目の HMAC-SHA1（Base64）', async () => {
    const url = 'https://example.com/sms/status';
    const params = { MessageSid: 'SM1', MessageStatus: 'delivered', To: '+819012345678' };
    const sig = createHmac('sha1', 'tok').update(url + 'MessageSidSM1MessageStatusdeliveredTo+819012345678').digest('base64');
    expect(await verifyTwilioSignature(url, params, sig, 'tok')).toBe(true);
    expect(await verifyTwilioSignature(url, { ...params, MessageStatus: 'failed' }, sig, 'tok')).toBe(false);
    expect(await verifyTwilioSignature(url, params, sig, 'other')).toBe(false);
    expect(await verifyTwilioSignature(url, params, undefined, 'tok')).toBe(false);
  });
});

describe('googleApi', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const b64urlToBuf = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  it('JWT を RS256 で署名してトークンを取得し、キャッシュして再利用する', async () => {
    const r = fakeFetch([{ body: { access_token: 'AT', expires_in: 3600 } }, { body: { values: [['a']] } }]);
    let t = 1_700_000_000_000;
    const g = createGoogleClient({ clientEmail: 'sa@proj.iam.gserviceaccount.com', privateKey: pem, scopes: ['https://www.googleapis.com/auth/spreadsheets'], subject: 'boss@example.com', fetchImpl: r.f, now: () => t });
    expect((await g.sheetsGet('sheet id', 'Sheet1!A1:B2')).values).toEqual([['a']]);
    expect(r.calls[0]!.url).toBe('https://oauth2.googleapis.com/token');
    const form = new URLSearchParams(r.calls[0]!.init.body);
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [h, c, s] = form.get('assertion')!.split('.');
    expect(JSON.parse(b64urlToBuf(h!).toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    const claim = JSON.parse(b64urlToBuf(c!).toString());
    expect(claim).toMatchObject({ iss: 'sa@proj.iam.gserviceaccount.com', aud: 'https://oauth2.googleapis.com/token', sub: 'boss@example.com', iat: 1_700_000_000, exp: 1_700_003_600 });
    expect(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, b64urlToBuf(s!))).toBe(true);
    expect(r.calls[1]!.url).toBe(`https://sheets.googleapis.com/v4/spreadsheets/sheet%20id/values/${encodeURIComponent('Sheet1!A1:B2')}`);
    expect(r.calls[1]!.init.headers.Authorization).toBe('Bearer AT');
    await g.sheetsGet('x', 'A1');
    expect(r.calls.filter((x) => x.url.includes('oauth2')).length).toBe(1); // キャッシュ
    t += 3_600_000; // 期限切れ → 再取得
    await g.sheetsGet('x', 'A1');
    expect(r.calls.filter((x) => x.url.includes('oauth2')).length).toBe(2);
  });
  it('同時呼び出しでもトークン取得は 1 回。環境変数由来の \\n 付き鍵も受け付ける', async () => {
    const r = fakeFetch([{ body: { access_token: 'AT', expires_in: 3600 } }, { body: {} }]);
    const g = createGoogleClient({ clientEmail: 'a@b', privateKey: pem.replace(/\n/g, '\\n'), scopes: ['s'], fetchImpl: r.f });
    await Promise.all([g.sheetsGet('a', 'A1'), g.sheetsGet('b', 'A1'), g.sheetsGet('c', 'A1')]);
    expect(r.calls.filter((x) => x.url.includes('oauth2')).length).toBe(1);
  });
  it('googleapis.com 以外へはトークンを送らない。Sheets の書き込みは RAW 既定', async () => {
    const r = fakeFetch([{ body: { access_token: 'AT', expires_in: 3600 } }, { body: {} }]);
    const g = createGoogleClient({ clientEmail: 'a@b', privateKey: pem, scopes: ['s'], fetchImpl: r.f });
    for (const u of ['https://evil.example/x', 'http://sheets.googleapis.com/x', 'https://googleapis.com.evil.example/x', 'https://notgoogleapis.com/x']) await expect(g.request('GET', u)).rejects.toThrow(RangeError);
    expect(r.calls).toHaveLength(0);
    await g.sheetsAppend('id', 'Sheet1!A:B', [['=HYPERLINK("http://evil")']]);
    expect(r.calls[1]!.url).toContain('valueInputOption=RAW');
    expect(JSON.parse(r.calls[1]!.init.body!)).toEqual({ values: [['=HYPERLINK("http://evil")']] });
  });
  it('エラーと不正な鍵', async () => {
    const g = createGoogleClient({ clientEmail: 'a@b', privateKey: pem, scopes: ['s'], fetchImpl: fakeFetch([{ status: 400, body: { error: 'invalid_grant' } }]).f });
    await expect(g.sheetsGet('a', 'A1')).rejects.toBeInstanceOf(GoogleApiError);
    const bad = createGoogleClient({ clientEmail: 'a@b', privateKey: '', scopes: ['s'], fetchImpl: fakeFetch([{ body: {} }]).f });
    await expect(bad.sheetsGet('a', 'A1')).rejects.toThrow(RangeError);
  });
  it('カレンダー: 予定の作成', async () => {
    const r = fakeFetch([{ body: { access_token: 'AT', expires_in: 3600 } }, { body: { id: 'e1', htmlLink: 'u' } }]);
    const g = createGoogleClient({ clientEmail: 'a@b', privateKey: pem, scopes: ['s'], fetchImpl: r.f });
    await g.calendarInsert('primary', { summary: '会議', start: '2026-11-10T10:00:00+09:00', end: '2026-11-10T11:00:00+09:00', attendees: ['x@example.com'] });
    expect(r.calls[1]!.url).toBe('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    expect(JSON.parse(r.calls[1]!.init.body!).attendees).toEqual([{ email: 'x@example.com' }]);
  });
});

describe('invoiceNumber(法人番号の入力欄向け関数)', () => {
  /** 検査用数字を独立に計算してテスト用の番号を作る。 */
  const make = (twelve: string) => {
    let sum = 0;
    for (let n = 1; n <= 12; n++) sum += Number(twelve[12 - n]) * (n % 2 === 1 ? 1 : 2);
    return `${9 - (sum % 9)}${twelve}`;
  };
  it('既知の番号と、1 桁違いの拒否', () => {
    expect(isValidCorporateNumber('7000012050002')).toBe(true);
    expect(isValidCorporateNumber('1000012050002')).toBe(false);
    expect(isValidCorporateNumber('700001205000')).toBe(false);
    expect(isValidCorporateNumber('7000012050002a')).toBe(false);
    for (const t of ['010001000001', '123456789012', '000000000000', '999999999999']) expect(isValidCorporateNumber(make(t))).toBe(true);
    const good = make('123456789012');
    const wrong = `${(Number(good[0]) + 1) % 10}${good.slice(1)}`;
    expect(isValidCorporateNumber(wrong)).toBe(false);
  });
  it('正規化: 全角・ハイフン・空白・小文字', () => {
    expect(parseCorporateNumber('７０００-０１２０-５０００２')).toBe('7000012050002');
    expect(parseCorporateNumber('7000012050003')).toBeNull();
    expect(parseInvoiceNumber('Ｔ７００００１２０５０００２')).toEqual({ valid: true, normalized: 'T7000012050002', digits: '7000012050002', kind: 'corporation' });
    expect(parseInvoiceNumber(' t7000-0120-50002 ')).toMatchObject({ valid: true, normalized: 'T7000012050002' });
    expect(parseInvoiceNumber('T7000012050003')).toMatchObject({ valid: true, kind: 'other' }); // 形式は正しいが検査用数字が合わない（個人の可能性）
    expect(parseInvoiceNumber('7000012050002')).toEqual({ valid: false, reason: 'format' }); // T が無い
    expect(parseInvoiceNumber('T700001205000')).toEqual({ valid: false, reason: 'format' });
    expect(formatCorporateNumber('7000012050002')).toBe('7000-0120-50002');
    expect(formatCorporateNumber('abc')).toBe('abc');
  });
});

describe('geo', () => {
  it('都道府県', () => {
    expect(prefectureName(13)).toBe('東京都');
    expect(prefectureName(0)).toBeNull();
    expect(prefectureName(48)).toBeNull();
    expect(prefectureCode('東京')).toBe(13);
    expect(prefectureCode('京都')).toBe(26);
    expect(prefectureCode('京都府')).toBe(26);
    expect(prefectureCode('北海道')).toBe(1);
    expect(prefectureCode('沖縄県')).toBe(47);
    expect(prefectureCode('都')).toBeNull();
    expect(prefectureCode('')).toBeNull();
    expect(splitPrefecture('東京都千代田区千代田１－１')).toEqual({ prefecture: '東京都', rest: '千代田区千代田1-1' });
    expect(splitPrefecture('千代田区')).toEqual({ prefecture: null, rest: '千代田区' });
    expect(splitPrefecture('神奈川県横浜市').prefecture).toBe('神奈川県');
  });
  it('住所の表記ゆれ: 丁目番号、全角、カタカナ語の長音は触らない', () => {
    expect(normalizeAddress('東京都千代田区１丁目２番３号　コーポ・ビル')).toBe('東京都千代田区1-2-3 コーポ・ビル');
    expect(normalizeAddress('大阪市北区梅田１－２－３')).toBe('大阪市北区梅田1-2-3');
    expect(normalizeAddress('梅田1ー2ー3')).toBe('梅田1-2-3');
    expect(normalizeAddress('コーポ　ハイツ')).toBe('コーポ ハイツ');
    expect(normalizeAddress('ビルディング４階')).toBe('ビルディング4階');
    expect(normalizeAddress('1丁目2番地3号')).toBe('1-2-3');
  });
  it('地方公共団体コードの検査数字', () => {
    for (const c of ['011002', '130001', '131016', '270008', '010006']) expect(isValidLocalGovCode(c)).toBe(true);
    expect(isValidLocalGovCode('131017')).toBe(false);
    expect(isValidLocalGovCode('13101')).toBe(false);
    expect(withLocalGovCheckDigit('13101')).toBe('131016');
    expect(() => withLocalGovCheckDigit('1310')).toThrow(RangeError);
    for (let i = 0; i < 200; i++) { const c = String(10000 + ((i * 7919) % 90000)); expect(isValidLocalGovCode(withLocalGovCheckDigit(c))).toBe(true); }
  });
  it('距離・半径・近傍', () => {
    const tokyo = { lat: 35.6812, lng: 139.7671 }, osaka = { lat: 34.7025, lng: 135.4959 };
    const km = distanceMeters(tokyo, osaka) / 1000;
    expect(km).toBeGreaterThan(395);
    expect(km).toBeLessThan(410);
    expect(distanceMeters(tokyo, tokyo)).toBe(0);
    expect(distanceMeters({ lat: 0, lng: 179.9 }, { lat: 0, lng: -179.9 })).toBeLessThan(25_000); // 日付変更線をまたぐ
    expect(() => distanceMeters({ lat: 91, lng: 0 }, tokyo)).toThrow(RangeError);
    expect(() => distanceMeters({ lat: NaN, lng: 0 }, tokyo)).toThrow(RangeError);
    expect(withinRadius(tokyo, { lat: 35.68, lng: 139.765 }, 1000)).toBe(true);
    expect(withinRadius(tokyo, osaka, 1000)).toBe(false);
    const stores = [{ name: 'osaka', ...osaka }, { name: 'near', lat: 35.69, lng: 139.77 }, { name: 'mid', lat: 35.0, lng: 139.0 }];
    expect(nearest(tokyo, stores).map((s) => s.name)).toEqual(['near', 'mid', 'osaka']);
    expect(nearest(tokyo, stores, { limit: 1 })[0]!.distance).toBeLessThan(2000);
    expect(nearest(tokyo, stores, { maxMeters: 5000 }).map((s) => s.name)).toEqual(['near']);
  });
});
