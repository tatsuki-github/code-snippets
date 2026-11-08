import { describe, expect, it } from 'vitest';
import { SECRET, SITE, world, type World } from './helpers';
import { expectApiError } from '../src/lib/apiTestKit';

const create = (w: World, c = w.editor, o: object = {}, acc = w.accA) => c.post(`/api/accounts/${acc.id}/popups`, w.popup(o));
const impressions = (w: World, popupId: string) => (w.db.prepare('SELECT COUNT(*) AS n FROM impressions WHERE popup_id = ?').get(popupId) as { n: number }).n;
const popupOf = (r: { body: { popup: { id: string } | null } }) => r.body.popup?.id ?? null;

describe('ポップアップの作成と検証', () => {
  it('表示内容は HTML を受け付けず、リンクは http(s) のみ。セレクター・色・位置・期間・URL 条件・頻度も検証する', async () => {
    const w = await world();
    const bad = async (o: object) => expectApiError(await create(w, w.editor, o), 422);
    const d = (x: object) => ({ design: { title: 'タイトル', body: '', position: 'center', accent: '#2563eb', ...x } });
    await bad(d({ title: '<script>alert(1)</script>' }));
    await bad(d({ body: '<img src=x onerror=alert(1)>' }));
    await bad(d({ buttonLabel: 'a<b' }));
    await bad(d({ title: 'あ'.repeat(61) }));
    await bad(d({ buttonUrl: 'javascript:alert(1)' }));
    await bad(d({ buttonUrl: 'data:text/html,<script>' }));
    await bad(d({ accent: 'red' }));
    await bad(d({ accent: '#12345' }));
    await bad({ trigger: { type: 'click', selector: 'a[href^=javascript:]' } });
    await bad({ trigger: { type: 'click', selector: '"><script>' } });
    await bad({ trigger: { type: 'click' } });
    await bad({ trigger: { type: 'scroll', percent: 0 } });
    await bad({ trigger: { type: 'scroll', percent: 101 } });
    await bad({ trigger: { type: 'page_load', delaySec: 601 } });
    await bad({ urlPatterns: ['/a*b/c'] });
    await bad({ urlPatterns: ['javascript:alert(1)'] });
    await bad({ cap: { mode: 'per_period', periodSec: 0 } });
    await bad({ cap: { mode: 'max_per_window', max: 0, windowSec: 60 } });
    await bad({ startsAt: '2026-12-02T00:00:00Z', endsAt: '2026-12-01T00:00:00Z' });
    await bad({ startsAt: 'いつか' });
    await bad({ name: '  ' });
    for (const ok of [{ trigger: { type: 'click', selector: '#buy-button' } }, { trigger: { type: 'click', selector: '.cta > a' } }, { trigger: { type: 'exit_intent' } }, { urlPatterns: ['/products/*', 'https://shop.example.com/cart'] }]) expect((await create(w, w.editor, ok)).status).toBe(201);
  });
  it('状態遷移: 下書き → 配信中 → 一時停止 → 配信中 → アーカイブ(終了)。不正な順序は 409。履歴に誰が操作したか残る', async () => {
    const w = await world();
    const id = (await create(w, w.ownerA)).body.popup.id as string;
    const ev = (name: string) => w.ownerA.post(`/api/accounts/${w.accA.id}/popups/${id}/${name}`);
    expectApiError(await ev('pause'), 409); // 下書きは一時停止できない
    expect((await ev('activate')).body.popup.status).toBe('active');
    expectApiError(await ev('activate'), 409);
    expect((await ev('pause')).body.popup.status).toBe('paused');
    expect((await ev('activate')).body.popup.status).toBe('active');
    expect((await ev('archive')).body.popup.status).toBe('archived');
    for (const e of ['activate', 'pause', 'archive']) expectApiError(await ev(e), 409);
    expectApiError(await w.ownerA.patch(`/api/accounts/${w.accA.id}/popups/${id}`, { version: 99, popup: w.popup() }), 409);
    const h = w.db.prepare("SELECT json_extract(new_values, '$.status') AS s, actor FROM audit_log WHERE table_name = 'popups' AND row_id = ? ORDER BY id").all(id) as { s: string; actor: string }[];
    expect(h.map((x) => x.s)).toEqual(['draft', 'active', 'paused', 'active', 'archived']);
    expect(h.every((x) => /^user:\d+$/.test(x.actor))).toBe(true);
    expectApiError(await w.ownerA.post(`/api/accounts/${w.accA.id}/popups/${crypto.randomUUID()}/activate`), 404);
  });
});

describe('配信 SDK: どのポップアップを出すか', () => {
  it('配信中だけが対象。下書き・一時停止・アーカイブ・期間外は出さない', async () => {
    const w = await world();
    const v = w.visitorId();
    const draft = (await create(w, w.ownerA)).body.popup.id as string;
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v).then((r) => r))).toBeNull();
    await w.ownerA.post(`/api/accounts/${w.accA.id}/popups/${draft}/activate`);
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBe(draft);
    await w.ownerA.post(`/api/accounts/${w.accA.id}/popups/${draft}/pause`);
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBeNull();
    const timed = await w.live({ startsAt: '2026-11-10T00:00:00Z', endsAt: '2026-11-11T00:00:00Z' });
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBeNull(); // まだ開始前(現在は 11/9)
    w.clock.set('2026-11-10T12:00:00Z');
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBe(timed);
    w.clock.set('2026-11-11T00:00:00Z');
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBeNull(); // 終了時刻ちょうどは対象外
  });
  it('URL 条件に合うページだけ。条件が空なら全ページ。配信内容にはトリガーと表示内容だけを返す', async () => {
    const w = await world();
    const v = w.visitorId();
    const id = await w.live({ urlPatterns: ['/products/*', 'https://shop.example.com/cart'], cap: { mode: 'always' } });
    expect(popupOf(await w.sdk(w.accA.sdkKey, `${SITE}/products/42?utm=ad`, v))).toBe(id);
    expect(popupOf(await w.sdk(w.accA.sdkKey, `${SITE}/cart`, v))).toBe(id);
    expect(popupOf(await w.sdk(w.accA.sdkKey, `${SITE}/products/42/reviews`, v))).toBeNull();
    expect(popupOf(await w.sdk(w.accA.sdkKey, 'https://other.example.com/cart', v))).toBeNull();
    const body = (await w.sdk(w.accA.sdkKey, `${SITE}/cart`, v)).body.popup;
    expect(Object.keys(body).sort()).toEqual(['design', 'id', 'trigger']);
    expect(JSON.stringify(body)).not.toMatch(/urlPatterns|cap|startsAt|version/); // 設定の内部は見せない
  });
  it('表示頻度: 1 回だけ / 一定期間あける / 期間内に N 回まで。記録した分だけ判定に効く', async () => {
    const w = await world();
    const once = await w.live({ cap: { mode: 'once' } });
    const v = w.visitorId();
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBe(once);
    expect((await w.shown(w.accA.sdkKey, once, v)).status).toBe(201);
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBeNull();
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', w.visitorId()))).toBe(once); // 別の訪問者には出る
    await w.ownerA.post(`/api/accounts/${w.accA.id}/popups/${once}/archive`);
    const period = await w.live({ cap: { mode: 'per_period', periodSec: 86_400 } });
    await w.shown(w.accA.sdkKey, period, v);
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBeNull();
    w.clock.advance(86_400_000);
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBe(period);
    await w.ownerA.post(`/api/accounts/${w.accA.id}/popups/${period}/archive`);
    const win = await w.live({ cap: { mode: 'max_per_window', max: 2, windowSec: 3600 } });
    await w.shown(w.accA.sdkKey, win, v); w.clock.advance(60_000); await w.shown(w.accA.sdkKey, win, v);
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBeNull();
    w.clock.advance(3600_000);
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBe(win);
  });
  it('1 ページに出すのは 1 つ(作成の早い順)。上限に達したものは飛ばして次を出す', async () => {
    const w = await world();
    const v = w.visitorId();
    const first = await w.live({ name: '先', cap: { mode: 'once' } });
    w.clock.advance(1000);
    const second = await w.live({ name: '後', cap: { mode: 'always' } });
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBe(first);
    await w.shown(w.accA.sdkKey, first, v);
    expect(popupOf(await w.sdk(w.accA.sdkKey, '/', v))).toBe(second);
  });
  it('表示の記録は上限を超えて受け付けない(SDK を改造した水増しの防止)。配信中でないもの・他のアカウントのものは 404', async () => {
    const w = await world();
    const v = w.visitorId();
    const id = await w.live({ cap: { mode: 'max_per_window', max: 2, windowSec: 3600 } });
    expect([(await w.shown(w.accA.sdkKey, id, v)).status, (await w.shown(w.accA.sdkKey, id, v)).status]).toEqual([201, 201]);
    expectApiError(await w.shown(w.accA.sdkKey, id, v), 429);
    expect(impressions(w, id)).toBe(2);
    const draft = (await create(w, w.ownerA)).body.popup.id as string;
    expectApiError(await w.shown(w.accA.sdkKey, draft, v), 404);
    expectApiError(await w.shown(w.accB.sdkKey, id, v), 404); // 他のアカウントのキーでは記録できない
    expectApiError(await w.shown('sdk_unknown', id, v), 404);
  });
  it('履歴は剪定され、増え続けない', async () => {
    const w = await world();
    const v = w.visitorId();
    const id = await w.live({ cap: { mode: 'per_period', periodSec: 60 } });
    for (let i = 0; i < 20; i++) { await w.shown(w.accA.sdkKey, id, v); w.clock.advance(61_000); }
    expect(impressions(w, id)).toBe(1); // 期間より古い履歴は消える
  });
  it('訪問者 ID の形式を検証。不明なキーは 404', async () => {
    const w = await world();
    await w.live();
    for (const bad of ['short', 'x'.repeat(65), 'has space and more chars', "'; DROP TABLE popups;--aaaaaaaa", '日本語の訪問者ＩＤです十六文字以上']) expectApiError(await w.sdk(w.accA.sdkKey, '/', bad), 422);
    expectApiError(await w.sdk('sdk_unknown', '/', w.visitorId()), 404);
    expectApiError(await w.client().get(`/sdk/${w.accA.sdkKey}/popup?visitor=${w.visitorId()}`), 422); // url なし
  });
  it('CORS: アカウントに登録したサイトだけが SDK を呼べる。管理 API は許可しない', async () => {
    const w = await world();
    await w.live();
    const v = w.visitorId();
    expect((await w.sdk(w.accA.sdkKey, '/', v, SITE)).headers.get('access-control-allow-origin')).toBe(SITE);
    expect((await w.sdk(w.accA.sdkKey, '/', v, 'https://evil.example')).headers.get('access-control-allow-origin')).toBeNull();
    expect((await w.sdk(w.accB.sdkKey, '/', v, SITE)).headers.get('access-control-allow-origin')).toBe(SITE); // B社も同じサイトを登録している
    const pre = (origin: string) => w.client().request('OPTIONS', `/sdk/${w.accA.sdkKey}/impressions`, undefined, { origin, 'access-control-request-method': 'POST' });
    expect((await pre(SITE)).status).toBe(204);
    expect((await pre('https://evil.example')).status).toBe(403);
    expect((await w.client().request('GET', '/api/accounts', undefined, { origin: SITE })).headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('配信結果の集計(Webhook)', () => {
  const ev = (id: string, type: string, timestamp = Date.parse('2026-11-09T01:00:00Z')) => ({ id, type, timestamp });
  it('署名を確認して集計する。同じイベントが再送されても 1 回だけ数える。未知の種類は無視', async () => {
    const w = await world();
    const r = await w.postEvents(w.accA.sdkKey, [ev('e1', 'delivered'), ev('e2', 'delivered'), ev('e3', 'read'), ev('e4', 'click'), ev('e5', 'unknown_type'), { type: 'read' }]);
    expect(r.body).toEqual({ processed: 4, duplicates: 0, ignored: 2 });
    const again = await w.postEvents(w.accA.sdkKey, [ev('e1', 'delivered'), ev('e6', 'delivered')]);
    expect(again.body).toEqual({ processed: 1, duplicates: 1, ignored: 0 });
    const s = (await w.viewer.get(`/api/accounts/${w.accA.id}/stats?from=2026-11-01&to=2026-11-30`)).body;
    expect(s.total).toEqual({ delivered: 3, read: 1, clicked: 1 });
    expect([s.readRate, s.clickRate]).toEqual([33.33, 33.33]);
  });
  it('署名が無い・違う・本文が改ざんされたものは 400。イベントが多すぎるものは 422', async () => {
    const w = await world();
    const body = JSON.stringify({ events: [ev('e1', 'delivered')] });
    const post = (b: string, sig: string | null, key = w.accA.sdkKey) => w.client().request('POST', `/webhooks/messages/${key}`, JSON.parse(b), sig ? { 'x-line-signature': sig } : {});
    expectApiError(await post(body, null), 400, 'bad_signature');
    expectApiError(await post(body, w.sign(body, 'wrong-secret')), 400);
    expectApiError(await post(body.replace('delivered', 'read'), w.sign(body)), 400); // 署名後の改ざん
    expectApiError(await post(body, w.sign(body), w.accB.sdkKey), 400); // 別アカウントの鍵では通らない
    expect((await post(body, w.sign(body))).status).toBe(200); // 対照
    expectApiError(await w.postEvents(w.accA.sdkKey, Array.from({ length: 101 }, (_, i) => ev(`m${i}`, 'delivered'))), 422);
    expectApiError(await post('{"events":"x"}', w.sign('{"events":"x"}')), 422);
  });
  it('集計日は JST。日をまたぐイベントは別の日に入る。チャネルシークレットは暗号化して保存', async () => {
    const w = await world();
    await w.postEvents(w.accA.sdkKey, [ev('a', 'delivered', Date.parse('2026-11-09T14:59:59Z')), ev('b', 'delivered', Date.parse('2026-11-09T15:00:00Z'))]);
    const s = (await w.ownerA.get(`/api/accounts/${w.accA.id}/stats?from=2026-11-01&to=2026-11-30`)).body;
    expect(s.days).toEqual([{ day: '2026-11-09', delivered: 1, read: 0, clicked: 0 }, { day: '2026-11-10', delivered: 1, read: 0, clicked: 0 }]);
    expect(JSON.stringify(w.db.prepare('SELECT channel_secret FROM accounts').all())).not.toContain(SECRET);
  });
  it('集計の閲覧は viewer 以上。期間の指定を検証し、他組織・未割り当てのアカウントは 404', async () => {
    const w = await world();
    const url = (acc: string, q: string) => `/api/accounts/${acc}/stats?${q}`;
    expect((await w.viewer.get(url(w.accA.id, 'from=2026-11-01&to=2026-11-30'))).status).toBe(200);
    for (const q of ['from=2026-11-30&to=2026-11-01', 'from=x&to=y', 'from=2026-11-01']) expectApiError(await w.viewer.get(url(w.accA.id, q)), 422);
    expectApiError(await w.viewer.get(url(w.accA2.id, 'from=2026-11-01&to=2026-11-30')), 404);
    expectApiError(await w.client().get(url(w.accA.id, 'from=2026-11-01&to=2026-11-30')), 401);
    expect((await w.ownerA.get(url(w.accA.id, 'from=2026-11-01&to=2026-11-30'))).body).toMatchObject({ readRate: null, clickRate: null });
  });
});
