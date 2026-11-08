import { describe, expect, it } from 'vitest';
import { PW, jpegWithGps, png, world, type World } from './helpers';
import { expectApiError } from '../src/lib/apiTestKit';
import { readImageInfo, readJpegExif } from '../src/lib/imageMeta';

const photoBytes = async (w: World, url: string, client = w.client()) => new Uint8Array(await (await client.request('GET', url)).raw.arrayBuffer());
const status = (w: World, id: string) => (w.db.prepare('SELECT status FROM vehicles WHERE id = ?').get(id) as { status: string }).status;
const search = (w: World, qs = '') => w.client().get(`/api/search?${qs}`);
const ids = (r: { body: { items: { id: string }[] } }) => r.body.items.map((i) => i.id);

describe('認証・権限', () => {
  it('一般利用者は自己登録できるが、role は常に member(role を指定しても無視)。登録の連打は制限', async () => {
    const w = await world({ rate: { register: 3 } });
    const c = w.client();
    const r = await c.post('/api/auth/register', { email: 'new@example.com', password: PW, role: 'admin' });
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe('member');
    const login = await c.post('/api/auth/login', { email: 'new@example.com', password: PW });
    c.setToken(login.body.accessToken);
    expectApiError(await c.post('/api/dealers', { name: 'x', prefecture: '熊本県' }), 403); // 管理者になれていない
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await w.client().post('/api/auth/register', { email: `u${i}@example.com`, password: PW })).status);
    expect(codes).toEqual([201, 201, 429, 429]); // 上のユーザーと合わせて 3 回まで
  });
  it('検索・詳細・画像は未ログインで見られるが、他は要ログイン。会員は車両を登録できない', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    expect((await w.client().get('/api/search')).status).toBe(200);
    expect((await w.client().get(`/api/vehicles/${id}`)).status).toBe(200);
    for (const [m, p] of [['get', '/api/favorites'], ['put', `/api/favorites/${id}`], ['get', '/api/inquiries'], ['post', '/api/vehicles']] as const) {
      expectApiError(await (m === 'get' ? w.client().get(p) : m === 'put' ? w.client().put(p) : w.client().post(p, {})), 401);
    }
    expectApiError(await w.m1.post('/api/vehicles', w.car()), 403);
    expectApiError(await w.m1.get('/api/dealer/vehicles'), 403);
    expectApiError(await w.a.post('/api/dealers', { name: 'x', prefecture: '熊本県' }), 403);
    expectApiError(await w.op.post('/api/users', { email: 'x@example.com', password: PW, role: 'dealer' }), 422); // 販売店スタッフには販売店が必要
  });
  it('停止中の販売店のスタッフは販売店の操作ができない', async () => {
    const w = await world();
    w.db.prepare("UPDATE dealers SET status = 'suspended' WHERE id = ?").run(w.dB);
    expectApiError(await w.b.post('/api/vehicles', w.car({ chassisNo: 'ABC-1234' })), 403);
  });
});

describe('車両の登録と公開', () => {
  it('入力の検証: 車台番号・メーカー・ボディ・年式・走行距離・価格・都道府県', async () => {
    const w = await world();
    const bad = async (o: object) => expectApiError(await w.a.post('/api/vehicles', w.car({ chassisNo: 'OK-1234567', ...o })), 422);
    await bad({ chassisNo: 'invalid' });
    await bad({ chassisNo: '日本語-1234' });
    await bad({ maker: 'unknown' });
    await bad({ body: 'rocket' });
    await bad({ year: 1900 });
    await bad({ year: 2099 });
    await bad({ mileageKm: -1 });
    await bad({ mileageKm: 3_000_000 });
    await bad({ price: 0 });
    await bad({ price: 1.5 });
    await bad({ fees: -1 });
    await bad({ prefecture: '火星' });
    await bad({ model: '  ' });
    expect((await w.a.post('/api/vehicles', w.car({ chassisNo: 'ｚｖｗ３０－１２３４５６７' }))).status).toBe(201); // 全角・小文字も正規化
    expect((w.db.prepare('SELECT chassis_no AS c FROM vehicles').get() as { c: string }).c).toBe('ZVW30-1234567');
  });
  it('支払総額は価格 + 諸費用。車台番号は販売店の中で一意(別の販売店は可)', async () => {
    const w = await world();
    const id = (await w.a.post('/api/vehicles', w.car())).body.vehicle.id as string;
    expect((w.db.prepare('SELECT total_price AS t FROM vehicles WHERE id = ?').get(id) as { t: number }).t).toBe(1_200_000);
    expectApiError(await w.a.post('/api/vehicles', w.car()), 409);
    expect((await w.b.post('/api/vehicles', w.car())).status).toBe(201);
  });
  it('下書きは公開されない。写真が 1 枚以上ないと公開できず、他店は触れない(404)', async () => {
    const w = await world();
    const id = (await w.a.post('/api/vehicles', w.car())).body.vehicle.id as string;
    expect((await search(w)).body.total).toBe(0);
    expectApiError(await w.client().get(`/api/vehicles/${id}`), 404);
    expectApiError(await w.m1.get(`/api/vehicles/${id}`), 404);
    expectApiError(await w.b.get(`/api/vehicles/${id}`), 404);
    expect((await w.a.get(`/api/vehicles/${id}`)).body.vehicle.chassisNo).toBe('ZVW30-1234567'); // 自店には見える(車台番号も)
    expectApiError(await w.a.post(`/api/vehicles/${id}/publish`), 403);
    expect((await w.upload(w.a, id)).status).toBe(201);
    expectApiError(await w.b.post(`/api/vehicles/${id}/publish`), 404);
    expectApiError(await w.upload(w.b, id), 404);
    expect((await w.a.post(`/api/vehicles/${id}/publish`)).body.vehicle.status).toBe('published');
    expect((await search(w)).body.total).toBe(1);
    expect((await w.client().get(`/api/vehicles/${id}`)).body.vehicle.chassisNo).toBeUndefined(); // 公開側には車台番号を出さない
  });
  it('公開 → 取り下げ → 再公開。成約にすると検索から消え、編集・写真追加もできない', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    expect((await w.a.post(`/api/vehicles/${id}/unpublish`)).body.vehicle.status).toBe('draft');
    expect((await search(w)).body.total).toBe(0);
    await w.a.post(`/api/vehicles/${id}/publish`);
    expectApiError(await w.a.post(`/api/vehicles/${id}/publish`), 409);
    expect((await w.a.post(`/api/vehicles/${id}/sell`)).body.vehicle.status).toBe('sold');
    expect((await search(w)).body.total).toBe(0);
    expect((await w.client().get(`/api/vehicles/${id}`)).body.vehicle.status).toBe('sold'); // 成約済みは詳細で「成約済み」と見せる
    expectApiError(await w.a.post(`/api/vehicles/${id}/unpublish`), 409);
    expectApiError(await w.a.patch(`/api/vehicles/${id}`, { version: 99, price: 1 }), 409);
    expectApiError(await w.upload(w.a, id), 409);
  });
  it('運営だけが非表示にでき、販売店は解除できない。非表示は検索・詳細・画像から消える', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    const photoUrl = (await w.client().get(`/api/vehicles/${id}`)).body.vehicle.photos[0].url as string;
    expectApiError(await w.a.post(`/api/admin/vehicles/${id}/hide`), 403);
    expectApiError(await w.m1.post(`/api/admin/vehicles/${id}/hide`), 403);
    expect((await w.op.post(`/api/admin/vehicles/${id}/hide`)).body.vehicle.status).toBe('hidden');
    expect((await search(w)).body.total).toBe(0);
    expectApiError(await w.client().get(`/api/vehicles/${id}`), 404);
    expect((await w.client().request('GET', photoUrl)).status).toBe(404);
    expect((await w.a.request('GET', photoUrl)).status).toBe(200); // 販売店本人は見える
    expectApiError(await w.a.post(`/api/vehicles/${id}/publish`), 409); // 販売店が勝手に再公開できない
    expectApiError(await w.a.post(`/api/admin/vehicles/${id}/unhide`), 403);
    expect((await w.op.post(`/api/admin/vehicles/${id}/unhide`)).body.vehicle.status).toBe('published');
    expect((await search(w)).body.total).toBe(1);
  });
  it('変更の履歴が残る(誰がいつ状態・価格を変えたか)', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    await w.op.post(`/api/admin/vehicles/${id}/hide`);
    const h = w.db.prepare("SELECT action, actor, json_extract(new_values, '$.status') AS s FROM audit_log WHERE table_name = 'vehicles' AND row_id = ? ORDER BY id").all(id) as { action: string; actor: string; s: string }[];
    expect(h.map((x) => x.s)).toEqual(['draft', 'published', 'hidden']);
    expect(new Set(h.map((x) => x.actor)).size).toBe(2); // 販売店スタッフと運営
  });
});

describe('更新・価格・走行距離', () => {
  it('楽観ロック: 古い version での更新は 409', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    const v = (await w.a.get(`/api/vehicles/${id}`)).body.vehicle.version as number;
    expect((await w.a.patch(`/api/vehicles/${id}`, { version: v, description: '更新 1' })).body.version).toBe(v + 1);
    expectApiError(await w.a.patch(`/api/vehicles/${id}`, { version: v, description: '競合' }), 409);
    expectApiError(await w.a.patch(`/api/vehicles/${id}`, { description: '版なし' }), 422);
    expectApiError(await w.b.patch(`/api/vehicles/${id}`, { version: v + 1, price: 1 }), 404);
  });
  it('公開中の走行距離は減らせない(メーター巻き戻しの防止)。下書きなら訂正できる', async () => {
    const w = await world();
    const draft = (await w.a.post('/api/vehicles', w.car({ chassisNo: 'DRF-1000', mileageKm: 50_000 }))).body.vehicle.id as string;
    expect((await w.a.patch(`/api/vehicles/${draft}`, { version: 1, mileageKm: 45_000 })).status).toBe(200);
    const id = await w.publish(w.a, { mileageKm: 50_000 });
    const v = (await w.a.get(`/api/vehicles/${id}`)).body.vehicle.version as number;
    expectApiError(await w.a.patch(`/api/vehicles/${id}`, { version: v, mileageKm: 49_999 }), 422, 'mileage_rollback');
    expect((await w.a.patch(`/api/vehicles/${id}`, { version: v, mileageKm: 50_100 })).status).toBe(200);
  });
  it('値下げは直前の価格を残して「値下げ」表示(14 日間)。値上げは表示しない', async () => {
    const w = await world();
    const id = await w.publish(w.a, { price: 1_000_000, fees: 100_000 });
    const v = () => w.a.get(`/api/vehicles/${id}`).then((r) => r.body.vehicle.version as number);
    await w.a.patch(`/api/vehicles/${id}`, { version: await v(), price: 900_000 });
    let item = (await search(w)).body.items[0];
    expect(item).toMatchObject({ totalPrice: 1_000_000, priceDropped: true, previousPrice: 1_100_000 });
    w.clock.advance(15 * 86_400_000);
    item = (await search(w)).body.items[0];
    expect(item).toMatchObject({ priceDropped: false, previousPrice: null });
    await w.a.patch(`/api/vehicles/${id}`, { version: await v(), fees: 300_000 }); // 値上げ(諸費用の増加)
    expect((await search(w)).body.items[0]).toMatchObject({ totalPrice: 1_200_000, priceDropped: false });
    expectApiError(await w.a.patch(`/api/vehicles/${id}`, { version: await v(), price: 0 }), 422);
  });
});

describe('写真', () => {
  it('撮影場所(GPS)などのメタデータを除去して保存し、向きだけ残す', async () => {
    const w = await world();
    const id = (await w.a.post('/api/vehicles', w.car())).body.vehicle.id as string;
    const original = jpegWithGps();
    expect(readJpegExif(original).hasGps).toBe(true);
    const r = await w.upload(w.a, id, original);
    expect(r.body.photo).toMatchObject({ position: 1, width: 400, height: 300 });
    await w.a.post(`/api/vehicles/${id}/publish`);
    const url = (await w.client().get(`/api/vehicles/${id}`)).body.vehicle.photos[0].url as string;
    const served = await photoBytes(w, url);
    expect(readImageInfo(served)).toMatchObject({ format: 'jpeg', width: 400, height: 300 });
    expect(readJpegExif(served)).toEqual({ orientation: 6, hasGps: false });
    expect(Buffer.from(served).includes('GPS-LAT')).toBe(false);
    const res = await w.client().request('GET', url);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const p = await w.upload(w.a, id, png(), 'image/png');
    expect(Buffer.from(await photoBytes(w, (await w.client().get(`/api/vehicles/${id}`)).body.vehicle.photos[1].url)).includes('secret')).toBe(false); // PNG のテキスト情報も除去
    expect(p.status).toBe(201);
  });
  it('中身で判定する: 画像でないもの・形式の偽装・巨大な画素数・サイズ超過・枚数超過を拒否', async () => {
    const w = await world();
    const id = (await w.a.post('/api/vehicles', w.car())).body.vehicle.id as string;
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
    expectApiError(await w.upload(w.a, id, svg, 'image/jpeg'), 422);                 // 画像と名乗る SVG
    expectApiError(await w.upload(w.a, id, jpegWithGps(), 'image/svg+xml'), 415);    // 種別の指定が許可外
    expectApiError(await w.upload(w.a, id, jpegWithGps(), 'text/html'), 415);
    expectApiError(await w.upload(w.a, id, new TextEncoder().encode('GIF89a......'), 'image/jpeg'), 422); // GIF は許可しない
    expectApiError(await w.upload(w.a, id, jpegWithGps({ w: 60000, h: 60000 })), 422);                 // 小さなファイルで巨大な画素数
    expectApiError(await w.upload(w.a, id, jpegWithGps({ padding: 5 * 1024 * 1024 })), 422);           // サイズ超過
    expectApiError(await w.upload(w.a, id, new Uint8Array(0)), 422);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM photos').get() as { n: number }).n).toBe(0);
    for (let i = 0; i < 20; i++) expect((await w.upload(w.a, id)).status).toBe(201);
    expectApiError(await w.upload(w.a, id), 409);
  });
  it('下書きの写真は他人には見えない', async () => {
    const w = await world();
    const id = (await w.a.post('/api/vehicles', w.car())).body.vehicle.id as string;
    const pid = (await w.upload(w.a, id)).body.photo.id as string;
    expect((await w.client().request('GET', `/photos/${pid}`)).status).toBe(404);
    expect((await w.m1.request('GET', `/photos/${pid}`)).status).toBe(404);
    expect((await w.b.request('GET', `/photos/${pid}`)).status).toBe(404);
    expect((await w.a.request('GET', `/photos/${pid}`)).status).toBe(200);
    expect((await w.op.request('GET', `/photos/${pid}`)).status).toBe(200);
  });
});

describe('検索', () => {
  const seed = async (w: World) => ({
    prius: await w.publish(w.a, { maker: 'toyota', model: 'プリウス', body: 'sedan', year: 2019, mileageKm: 42_000, price: 1_100_000, fees: 100_000, hybrid: true, color: 'white', prefecture: '熊本県' }),
    aqua: await w.publish(w.a, { maker: 'toyota', model: 'アクア', body: 'compact', year: 2017, mileageKm: 80_000, price: 700_000, fees: 100_000, hybrid: true, color: 'blue', prefecture: '熊本県' }),
    harrier: await w.publish(w.b, { maker: 'toyota', model: 'ハリアー', body: 'suv', year: 2021, mileageKm: 20_000, price: 2_800_000, fees: 200_000, hybrid: false, color: 'black', prefecture: '東京都' }),
    fit: await w.publish(w.b, { maker: 'honda', model: 'フィット', body: 'compact', year: 2018, mileageKm: 60_000, price: 800_000, fees: 100_000, hybrid: true, color: 'white', prefecture: '東京都' }),
    vezel: await w.publish(w.b, { maker: 'honda', model: 'ヴェゼル', body: 'suv', year: 2020, mileageKm: 30_000, price: 1_900_000, fees: 100_000, hybrid: false, color: 'black', prefecture: '東京都' }),
  });
  it('絞り込み: メーカー(複数)・価格・年式・走行距離・ハイブリッド・地域・ボディ', async () => {
    const w = await world();
    const s = await seed(w);
    expect((await search(w)).body.total).toBe(5);
    expect(ids(await search(w, 'maker=honda')).sort()).toEqual([s.fit, s.vezel].sort());
    expect((await search(w, 'maker=toyota&maker=honda')).body.total).toBe(5);
    expect(ids(await search(w, 'price_max=900000&sort=price'))).toEqual([s.aqua, s.fit]);
    expect(ids(await search(w, 'price_min=1000000&price_max=2000000&sort=price'))).toEqual([s.prius, s.vezel]);
    expect(ids(await search(w, 'year_min=2020&sort=-year'))).toEqual([s.harrier, s.vezel]);
    expect(ids(await search(w, 'mileage_max=50000&sort=mileage'))).toEqual([s.harrier, s.vezel, s.prius]);
    expect((await search(w, 'hybrid=1')).body.total).toBe(3);
    expect(ids(await search(w, 'prefecture=熊本県&sort=price'))).toEqual([s.aqua, s.prius]);
    expect(ids(await search(w, 'body=suv&color=black&sort=price'))).toEqual([s.vezel, s.harrier]);
    expect(ids(await search(w, 'maker=toyota&hybrid=1&price_max=1000000'))).toEqual([s.aqua]);
  });
  it('キーワードはかな・全角半角の違いを吸収する(ぷりうす / ﾌﾟﾘｳｽ / プリウス / トヨタ)', async () => {
    const w = await world();
    const s = await seed(w);
    for (const q of ['プリウス', 'ぷりうす', 'ﾌﾟﾘｳｽ', 'PRIUS'.toLowerCase() === 'prius' ? 'プリ' : 'x']) expect(ids(await search(w, `q=${encodeURIComponent(q)}`)), q).toEqual([s.prius]);
    expect((await search(w, `q=${encodeURIComponent('とよた')}`)).body.total).toBe(3);
    expect((await search(w, `q=${encodeURIComponent('トヨタ 白')}`)).body.total).toBe(0); // 色は英語コードで保存(色名の日本語対応は別途)
    expect(ids(await search(w, `q=${encodeURIComponent('ホンダ white')}`))).toEqual([s.fit]);
  });
  it('並び替え・ページング・件数の上限', async () => {
    const w = await world();
    await seed(w);
    const page1 = (await search(w, 'sort=price&limit=2')).body;
    expect(page1).toMatchObject({ total: 5, page: 1, limit: 2, totalPages: 3, hasNext: true });
    expect(page1.items.map((i: { totalPrice: number }) => i.totalPrice)).toEqual([800_000, 900_000]);
    const page3 = (await search(w, 'sort=price&limit=2&page=3')).body;
    expect(page3.items).toHaveLength(1);
    expect(page3.hasNext).toBe(false);
    expect((await search(w, 'sort=-price&limit=1')).body.items[0].totalPrice).toBe(3_000_000);
    expect((await search(w, 'limit=1000')).body.limit).toBe(50); // 上限に収める
    expect((await search(w, 'page=99')).body.items).toEqual([]);
  });
  it('ファセット件数: 選択中の項目は自身の条件を除いて数える(選び直せる)。価格帯の最小・最大も返す', async () => {
    const w = await world();
    await seed(w);
    const f = (await search(w, 'maker=toyota&body=compact')).body.facets;
    expect(f.maker).toEqual([{ value: 'honda', count: 1 }, { value: 'toyota', count: 1 }]); // ボディ=コンパクトだけで数える
    expect(f.body.map((x: { value: string }) => x.value).sort()).toEqual(['compact', 'sedan', 'suv']); // メーカー=トヨタだけで数える(プリウス・アクア・ハリアー)
    expect(f.price).toEqual({ min: 800_000, max: 800_000 }); // 条件全体(トヨタのコンパクト = アクアだけ)での最小・最大
    const all = (await search(w, '')).body.facets;
    expect(all.prefecture).toEqual(expect.arrayContaining([{ value: '東京都', count: 3 }, { value: '熊本県', count: 2 }]));
  });
  it('公開中以外は結果にもファセットにも現れない', async () => {
    const w = await world();
    const s = await seed(w);
    await w.a.post(`/api/vehicles/${s.prius}/sell`);
    await w.op.post(`/api/admin/vehicles/${s.fit}/hide`);
    await w.a.post('/api/vehicles', w.car({ chassisNo: 'DRAFT-1234', maker: 'mazda' }));
    const r = (await search(w)).body;
    expect(r.total).toBe(3);
    expect(r.facets.maker.map((x: { value: string }) => x.value)).not.toContain('mazda');
    expect(r.facets.maker).toEqual([{ value: 'toyota', count: 2 }, { value: 'honda', count: 1 }]);
  });
  it('不正な条件は 422。SQL インジェクションを試しても何も起きない', async () => {
    const w = await world();
    await seed(w);
    for (const bad of ['price_min=abc', 'price_min=500&price_max=100', 'year_min=1.5', 'hybrid=maybe', 'sort=hack', 'sort=price;DROP TABLE vehicles', 'page=abc', 'limit=-1', `q=${'あ'.repeat(101)}`]) expectApiError(await search(w, bad), 422);
    for (const evil of ["maker=toyota' OR '1'='1", "q=x'; DROP TABLE vehicles;--", 'q=%25', 'q=_', "body=suv') OR ('1'='1", 'sort=-price,-(SELECT 1)']) {
      const r = await search(w, evil);
      expect([200, 422], evil).toContain(r.status);
      if (r.status === 200) expect(r.body.total, evil).toBe(0);
    }
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM vehicles').get() as { n: number }).n).toBe(5);
  });
  it('一覧には一部の情報だけ(車台番号・閲覧数・販売店の連絡先は出さない)。ログイン中はキャッシュさせない', async () => {
    const w = await world();
    await seed(w);
    const r = await search(w);
    expect(JSON.stringify(r.body.items[0])).not.toMatch(/chassis|views|version|phone/);
    expect(r.headers.get('cache-control')).toBe('public, max-age=30');
    expect((await w.m1.get('/api/search')).headers.get('cache-control')).toContain('no-store');
    expect(r.body.items[0].photoUrl).toMatch(/^\/photos\//);
  });
  it('閲覧数は一般の閲覧でだけ増える(販売店本人の閲覧は数えない)', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    await w.client().get(`/api/vehicles/${id}`);
    await w.m1.get(`/api/vehicles/${id}`);
    await w.a.get(`/api/vehicles/${id}`);
    expect((await w.a.get(`/api/vehicles/${id}`)).body.vehicle.views).toBe(2);
  });
});

describe('お気に入り', () => {
  it('追加は何度でも同じ(重複しない)、外せる。公開されていない車両は追加できない。成約済みは状態つきで残る', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    const draft = (await w.a.post('/api/vehicles', w.car({ chassisNo: 'DRF-1234' }))).body.vehicle.id as string;
    expect((await w.m1.put(`/api/favorites/${id}`)).status).toBe(200);
    expect((await w.m1.put(`/api/favorites/${id}`)).status).toBe(200);
    expect((await w.m1.get('/api/favorites')).body.favorites).toHaveLength(1);
    expectApiError(await w.m1.put(`/api/favorites/${draft}`), 404);
    expectApiError(await w.m1.put('/api/favorites/unknown'), 404);
    expect((await w.m2.get('/api/favorites')).body.favorites).toEqual([]); // 他人のお気に入りは見えない
    await w.a.post(`/api/vehicles/${id}/sell`);
    expect((await w.m1.get('/api/favorites')).body.favorites[0]).toMatchObject({ id, status: 'sold' });
    expect((await w.m1.delete(`/api/favorites/${id}`)).status).toBe(204);
    expect((await w.m1.delete(`/api/favorites/${id}`)).status).toBe(204); // 外すのも何度でも同じ
    expect((await w.m1.get('/api/favorites')).body.favorites).toEqual([]);
  });
  it('非表示にされた車両はお気に入りの一覧からも消える。件数の上限は 200', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    await w.m1.put(`/api/favorites/${id}`);
    await w.op.post(`/api/admin/vehicles/${id}/hide`);
    expect((await w.m1.get('/api/favorites')).body.favorites).toEqual([]);
    const mid = (w.db.prepare("SELECT id FROM users WHERE email = 'm1@example.com'").get() as { id: number }).id;
    const target = await w.publish(w.a);
    const ins = w.db.prepare('INSERT INTO favorites (user_id, vehicle_id, created_at) VALUES (?, ?, ?)');
    for (let i = 0; i < 200; i++) { const v = await w.publish(w.b); ins.run(mid, v, '2026-11-01T00:00:00Z'); }
    expectApiError(await w.m1.put(`/api/favorites/${target}`), 409);
  });
});

describe('問い合わせ', () => {
  const body = { name: '山田 太郎', phone: '090-1234-5678', message: 'この車の修復歴と、試乗が可能かを教えてください。' };
  it('会員が公開中の車両に送り、その販売店だけが見られる。電話番号は正規化して保存', async () => {
    const w = await world();
    const mine = await w.publish(w.a);
    const other = await w.publish(w.b);
    expect((await w.m1.post(`/api/vehicles/${mine}/inquiries`, body)).status).toBe(201);
    expect((await w.m1.post(`/api/vehicles/${other}/inquiries`, body)).status).toBe(201);
    const list = (await w.a.get('/api/inquiries')).body.inquiries;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ vehicleId: mine, name: '山田 太郎', phone: '09012345678', status: 'unread' });
    expect((await w.b.get('/api/inquiries')).body.inquiries).toHaveLength(1);
    expectApiError(await w.m1.get('/api/inquiries'), 403); // 会員は販売店の受信箱を見られない
  });
  it('既読にできるのは自店の問い合わせだけ。未読のうちは同じ車への重複送信を止め、既読後は再送できる', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    const iid = (await w.m1.post(`/api/vehicles/${id}/inquiries`, body)).body.inquiry.id as string;
    expectApiError(await w.m1.post(`/api/vehicles/${id}/inquiries`, body), 409);
    expectApiError(await w.b.post(`/api/inquiries/${iid}/read`), 404);
    expect((await w.m2.post(`/api/vehicles/${id}/inquiries`, body)).status).toBe(201); // 別の会員は送れる
    expect((await w.a.post(`/api/inquiries/${iid}/read`)).status).toBe(200);
    expect((await w.m1.post(`/api/vehicles/${id}/inquiries`, body)).status).toBe(201);
  });
  it('送信回数は 1 時間に 3 件まで', async () => {
    const w = await world();
    const cars = [await w.publish(w.a), await w.publish(w.a), await w.publish(w.a), await w.publish(w.a)];
    for (const c of cars.slice(0, 3)) expect((await w.m1.post(`/api/vehicles/${c}/inquiries`, body)).status).toBe(201);
    expectApiError(await w.m1.post(`/api/vehicles/${cars[3]}/inquiries`, body), 429, 'rate_limited');
    w.clock.advance(61 * 60_000);
    expect((await w.m1.post(`/api/vehicles/${cars[3]}/inquiries`, body)).status).toBe(201);
  });
  it('入力の検証と対象車両の状態: 短すぎる本文・不正な電話・販売店からの送信・非公開/成約済み', async () => {
    const w = await world();
    const id = await w.publish(w.a);
    expectApiError(await w.m1.post(`/api/vehicles/${id}/inquiries`, { ...body, message: '短い' }), 422);
    expectApiError(await w.m1.post(`/api/vehicles/${id}/inquiries`, { ...body, phone: '123' }), 422);
    expectApiError(await w.m1.post(`/api/vehicles/${id}/inquiries`, { ...body, name: '  ' }), 422);
    expectApiError(await w.a.post(`/api/vehicles/${id}/inquiries`, body), 403);
    expect((await w.m1.post(`/api/vehicles/${id}/inquiries`, { name: '匿名', message: '電話番号なしで問い合わせます。在庫はありますか。' })).status).toBe(201);
    await w.a.post(`/api/vehicles/${id}/sell`);
    expectApiError(await w.m2.post(`/api/vehicles/${id}/inquiries`, body), 404);
  });
});
