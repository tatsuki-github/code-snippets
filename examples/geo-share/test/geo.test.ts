import { describe, expect, it } from 'vitest';
import { ASO, KUMAMOTO_CASTLE, KUMAMOTO_STATION, PW, SUIZENJI, point, setup, square } from './helpers';
import { expectApiError } from '../src/lib/apiTestKit';

async function world(o: Parameters<typeof setup>[0] = {}) {
  const s = await setup(o);
  await s.addUser('admin@example.com', 'admin');
  for (const e of ['owner@example.com', 'viewer@example.com', 'editor@example.com', 'other@example.com']) await s.addUser(e);
  const [admin, owner, viewer, editor, other] = await Promise.all(['admin', 'owner', 'viewer', 'editor', 'other'].map((n) => s.login(`${n}@example.com`)));
  const layerId = (await owner!.post('/api/layers', { name: '避難所' })).body.layer.id as string;
  return { ...s, admin: admin!, owner: owner!, viewer: viewer!, editor: editor!, other: other!, layerId };
}
type W = Awaited<ReturnType<typeof world>>;
const shareAll = async (w: W) => {
  expect((await w.owner.post(`/api/layers/${w.layerId}/shares`, { email: 'viewer@example.com', permission: 'viewer' })).status).toBe(201);
  expect((await w.owner.post(`/api/layers/${w.layerId}/shares`, { email: 'editor@example.com', permission: 'editor' })).status).toBe(201);
};
const q = (w: W, qs: string, c = w.owner) => c.get(`/api/layers/${w.layerId}/features?${qs}`);

describe('認証・ユーザー', () => {
  it('未認証は 401。ユーザー作成は管理者だけで、自己登録はできない', async () => {
    const w = await world();
    expectApiError(await w.client().get('/api/layers'), 401);
    expectApiError(await w.owner.post('/api/users', { email: 'x@example.com', password: PW }), 403);
    expect((await w.admin.post('/api/users', { email: 'new@example.com', password: PW })).status).toBe(201);
    expectApiError(await w.admin.post('/api/users', { email: 'new@example.com', password: PW }), 409);
    expectApiError(await w.client().post('/api/auth/register', { email: 'z@example.com', password: PW }), 401);
  });
});

describe('レイヤーと共有', () => {
  it('他人のレイヤーは存在しないものとして扱う(404)。管理者は全件見える', async () => {
    const w = await world();
    expectApiError(await q(w, '', w.other), 404);
    expectApiError(await w.other.delete(`/api/layers/${w.layerId}`), 404);
    expectApiError(await w.other.get(`/api/layers/${w.layerId}/stats`), 404);
    expectApiError(await w.owner.get('/api/layers/not-a-layer/stats'), 404);
    expectApiError(await w.owner.get(`/api/layers/${encodeURIComponent("x' OR '1'='1")}/stats`), 404);
    expect((await w.other.get('/api/layers')).body.layers).toEqual([]);
    expect((await w.owner.get('/api/layers')).body.layers).toHaveLength(1);
    expect((await w.admin.get('/api/layers')).body.layers).toHaveLength(1);
    expect((await q(w, '', w.admin)).status).toBe(200);
  });
  it('viewer は閲覧のみ、editor は編集まで、共有・削除は所有者だけ', async () => {
    const w = await world();
    await shareAll(w);
    expect((await w.viewer.get('/api/layers')).body.layers[0].level).toBe('viewer');
    expect((await w.viewer.get(`/api/layers/${w.layerId}/export`)).status).toBe(200);
    expectApiError(await w.viewer.post(`/api/layers/${w.layerId}/features`, point(KUMAMOTO_CASTLE)), 403, 'forbidden');
    expectApiError(await w.viewer.post(`/api/layers/${w.layerId}/import`, { type: 'FeatureCollection', features: [] }), 403);
    expect((await w.editor.post(`/api/layers/${w.layerId}/features`, point(KUMAMOTO_CASTLE))).status).toBe(201);
    expectApiError(await w.editor.post(`/api/layers/${w.layerId}/shares`, { email: 'other@example.com', permission: 'viewer' }), 403);
    expectApiError(await w.editor.post(`/api/layers/${w.layerId}/links`, { ttlHours: 1 }), 403);
    expectApiError(await w.editor.delete(`/api/layers/${w.layerId}`), 403);
  });
  it('共有の解除で即座に見えなくなる。存在しない宛先・所有者本人への共有は 422', async () => {
    const w = await world();
    await shareAll(w);
    const viewerId = (await w.db.prepare("SELECT id FROM users WHERE email = 'viewer@example.com'").get() as { id: number }).id;
    expect((await w.owner.delete(`/api/layers/${w.layerId}/shares/${viewerId}`)).status).toBe(204);
    expectApiError(await q(w, '', w.viewer), 404);
    expectApiError(await w.owner.post(`/api/layers/${w.layerId}/shares`, { email: 'nobody@example.com', permission: 'viewer' }), 422);
    expectApiError(await w.owner.post(`/api/layers/${w.layerId}/shares`, { email: 'owner@example.com', permission: 'viewer' }), 422);
    expect((await w.owner.post(`/api/layers/${w.layerId}/shares`, { email: 'editor@example.com', permission: 'viewer' })).status).toBe(201); // 権限の変更(editor → viewer)
    expectApiError(await w.editor.post(`/api/layers/${w.layerId}/features`, point(KUMAMOTO_CASTLE)), 403);
  });
});

describe('図形の検証', () => {
  it('緯度経度の取り違え・閉じていないリング・GeometryCollection・巨大入力は 422', async () => {
    const w = await world();
    const post = (f: unknown) => w.owner.post(`/api/layers/${w.layerId}/features`, f);
    expectApiError(await post(point([32.79, 130.7])), 422, 'invalid'); // 緯度経度が逆
    expectApiError(await post({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] } }), 422);
    expectApiError(await post({ type: 'Feature', properties: {}, geometry: { type: 'GeometryCollection', geometries: [] } }), 422);
    expectApiError(await post({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: Array.from({ length: 10_001 }, (_, i) => [i / 100_000, 0]) } }), 422);
    expectApiError(await post({ type: 'Feature', properties: { big: 'x'.repeat(30_000) }, geometry: point(KUMAMOTO_CASTLE).geometry }), 422);
    expectApiError(await post({ type: 'Point', coordinates: [0, 0] }), 422); // Feature ではない
    expect((await q(w, '')).body.total).toBe(0);
  });
  it('一括取り込みは全か無か: 1 件でも不正なら 1 件も入らない。成功時は座標を 6 桁に丸める', async () => {
    const w = await world();
    const bad = await w.owner.post(`/api/layers/${w.layerId}/import`, { type: 'FeatureCollection', features: [point(KUMAMOTO_CASTLE), point([999, 0])] });
    expectApiError(bad, 422);
    expect((await q(w, '')).body.total).toBe(0);
    const ok = await w.owner.post(`/api/layers/${w.layerId}/import`, { type: 'FeatureCollection', features: [point([130.70581234567, 32.80641234567]), point(KUMAMOTO_STATION)] });
    expect(ok.body.imported).toBe(2);
    const got = (await q(w, '')).body.features.map((f: { geometry: { coordinates: number[] } }) => f.geometry.coordinates);
    expect(got).toContainEqual([130.705812, 32.806412]);
  });
  it('件数の上限・非 FeatureCollection', async () => {
    const w = await world();
    const many = { type: 'FeatureCollection', features: Array.from({ length: 5001 }, () => point(KUMAMOTO_CASTLE)) };
    expectApiError(await w.owner.post(`/api/layers/${w.layerId}/import`, many), 422);
    expectApiError(await w.owner.post(`/api/layers/${w.layerId}/import`, point(KUMAMOTO_CASTLE)), 422);
    expect((await w.owner.post(`/api/layers/${w.layerId}/import`, { type: 'FeatureCollection', features: [] })).body.imported).toBe(0);
  });
});

describe('空間検索', () => {
  const seed = async (w: W) => {
    const donut = { type: 'Feature', properties: { name: '公園(池あり)' }, geometry: { type: 'Polygon', coordinates: [
      [[130.70, 32.79], [130.72, 32.79], [130.72, 32.81], [130.70, 32.81], [130.70, 32.79]],
      [[130.708, 32.798], [130.712, 32.798], [130.712, 32.802], [130.708, 32.802], [130.708, 32.798]],
    ] } };
    const road = { type: 'Feature', properties: { name: '国道' }, geometry: { type: 'LineString', coordinates: [[130.6, 32.7903], [130.8, 32.7903]] } };
    await w.owner.post(`/api/layers/${w.layerId}/import`, { type: 'FeatureCollection', features: [point(KUMAMOTO_CASTLE, '熊本城'), point(KUMAMOTO_STATION, '熊本駅'), point(SUIZENJI, '水前寺'), point(ASO, '阿蘇'), donut, road] });
  };
  const names = (r: { body: { features: { properties: { name: string } }[] } }) => r.body.features.map((f) => f.properties.name);
  it('bbox: 範囲内だけ。阿蘇は含まれない', async () => {
    const w = await world();
    await seed(w);
    expect(names(await q(w, 'bbox=130.6,32.7,130.8,32.9')).sort()).toEqual(['公園(池あり)', '国道', '水前寺', '熊本城', '熊本駅'].sort());
    expect(names(await q(w, 'bbox=131,32.8,131.2,33'))).toEqual(['阿蘇']);
    expect((await q(w, 'bbox=0,0,1,1')).body.total).toBe(0);
  });
  it('near: 近い順に距離つき。面・線は辺までの距離で判定する', async () => {
    const w = await world();
    await seed(w);
    const r = await q(w, `near=${KUMAMOTO_STATION.join(',')}&radius=3000`);
    expect(names(r)[0]).toBe('国道'); // 熊本駅(32.7903)のほぼ真上を通る線
    expect(r.body.features[0].distance).toBeLessThan(5);
    expect(names(r)).toContain('公園(池あり)'); // 駅は公園の外だが、辺までは 1km 前後
    expect(names(r)).not.toContain('阿蘇');
    const d = r.body.features.map((f: { distance: number }) => f.distance);
    expect([...d].sort((a: number, b: number) => a - b)).toEqual(d);
    expect(names(await q(w, `near=${ASO.join(',')}&radius=500`))).toEqual(['阿蘇']);
  });
  it('contains: 点を含む面だけ。穴の中は含まない', async () => {
    const w = await world();
    await seed(w);
    expect(names(await q(w, 'contains=130.704,32.795'))).toEqual(['公園(池あり)']);
    expect((await q(w, 'contains=130.71,32.80')).body.total).toBe(0); // 池の中
    expect((await q(w, 'contains=130.5,32.5')).body.total).toBe(0);
  });
  it('type と limit。limit を超えたら truncated', async () => {
    const w = await world();
    await seed(w);
    expect((await q(w, 'type=Point')).body.total).toBe(4);
    const r = await q(w, 'type=Point&limit=2');
    expect([r.body.features.length, r.body.total, r.body.truncated]).toEqual([2, 4, true]);
  });
  it('条件の誤りは 422(範囲外・逆向き・半径なし・上限超え・型)', async () => {
    const w = await world();
    for (const bad of ['bbox=1,2,3', 'bbox=a,b,c,d', 'bbox=130.8,32.7,130.6,32.9', 'bbox=-181,0,0,0', 'bbox=0,0,0,91', 'near=130,32', 'near=130,32&radius=0', 'near=130,32&radius=100001', 'near=130,32&radius=abc', 'near=32.8,130.7x&radius=10', 'contains=200,0', 'limit=0', 'limit=1001', 'limit=1.5', 'type=Circle', "type=Point' OR '1'='1"]) {
      expectApiError(await q(w, bad), 422);
    }
  });
  it('削除した図形は検索にも出力にも出ない', async () => {
    const w = await world();
    await seed(w);
    const castle = (await q(w, 'type=Point')).body.features.find((f: { properties: { name: string } }) => f.properties.name === '熊本城');
    expect((await w.owner.delete(`/api/features/${castle.id}`)).status).toBe(204);
    expect(names(await q(w, 'type=Point'))).not.toContain('熊本城');
    expect((await w.owner.get(`/api/layers/${w.layerId}/export`)).body.features).toHaveLength(5);
    expectApiError(await w.owner.delete(`/api/features/${castle.id}`), 404);
  });
  it('広すぎる検索は 422(全件走査を許さない)', async () => {
    const w = await world();
    const rows = 20_050;
    const ins = w.db.prepare("INSERT INTO features (id, layer_id, geometry_type, geometry, min_lng, min_lat, max_lng, max_lat, created_by) VALUES (?, ?, 'Point', '{\"type\":\"Point\",\"coordinates\":[130,32]}', 130, 32, 130, 32, 1)");
    w.db.exec('BEGIN');
    for (let i = 0; i < rows; i++) ins.run(`f${i}`, w.layerId);
    w.db.exec('COMMIT');
    expectApiError(await q(w, 'bbox=129,31,131,33'), 422, 'too_broad');
    expect((await q(w, 'bbox=0,0,1,1')).status).toBe(200);
  });
});

describe('更新・競合・履歴', () => {
  it('楽観ロック: 古い version での更新は 409、成功すると version が進み、検索結果も更新される', async () => {
    const w = await world();
    await shareAll(w);
    const id = (await w.owner.post(`/api/layers/${w.layerId}/features`, point(KUMAMOTO_CASTLE, '旧名'))).body.id as string;
    const first = await w.owner.patch(`/api/features/${id}`, { version: 1, properties: { name: '新名' } });
    expect(first.body.feature).toMatchObject({ version: 2, properties: { name: '新名' } });
    expectApiError(await w.editor.patch(`/api/features/${id}`, { version: 1, properties: { name: '競合' } }), 409, 'conflict');
    expect((await w.editor.patch(`/api/features/${id}`, { version: 2, geometry: point(ASO).geometry })).body.feature.version).toBe(3);
    expect((await q(w, 'bbox=131,32.8,131.2,33')).body.total).toBe(1); // 外接矩形の列も更新されている
    expect((await q(w, 'bbox=130.6,32.7,130.8,32.9')).body.total).toBe(0);
    expectApiError(await w.viewer.patch(`/api/features/${id}`, { version: 3, properties: {} }), 403);
    expectApiError(await w.other.patch(`/api/features/${id}`, { version: 3, properties: {} }), 404);
    expectApiError(await w.owner.patch(`/api/features/${id}`, { version: 3, geometry: point([200, 0]).geometry }), 422);
    expectApiError(await w.owner.patch(`/api/features/${id}`, { properties: {} }), 422); // version 必須
    expectApiError(await w.owner.patch(`/api/features/${id}`, { version: 3, properties: JSON.parse('{"__proto__":{"x":1}}') }), 422);
  });
  it('履歴: 誰がいつ何を変えたか。閲覧者は見られない', async () => {
    const w = await world();
    await shareAll(w);
    const id = (await w.editor.post(`/api/layers/${w.layerId}/features`, point(KUMAMOTO_CASTLE, 'A'))).body.id as string;
    await w.owner.patch(`/api/features/${id}`, { version: 1, properties: { name: 'B' } });
    await w.owner.delete(`/api/features/${id}`);
    const h = (await w.owner.get(`/api/features/${id}/history`)).body.history;
    expect(h.map((x: { action: string }) => x.action)).toEqual(['insert', 'update', 'update']);
    expect(h[0].actor).toMatch(/^user:\d+$/);
    expect(h[1].oldValues.properties.name).toBe('A');
    expect(h[1].newValues.properties.name).toBe('B');
    expect(h[2].newValues.deleted_at).toBeTruthy();
    expect(h[0].actor).not.toBe(h[1].actor); // 作成者(editor)と更新者(owner)
    expectApiError(await w.viewer.get(`/api/features/${id}/history`), 403);
    expectApiError(await w.other.get(`/api/features/${id}/history`), 404);
    expect(() => w.db.prepare('DELETE FROM audit_log').run()).toThrow(/append-only/); // 履歴は消せない
  });
});

describe('共有リンク(ログイン不要の閲覧専用)', () => {
  it('作成 → 未認証で閲覧 → 失効。トークンは DB に保存されない', async () => {
    const w = await world();
    await w.owner.post(`/api/layers/${w.layerId}/features`, point(KUMAMOTO_CASTLE, '熊本城'));
    const link = (await w.owner.post(`/api/layers/${w.layerId}/links`, { ttlHours: 24 })).body.link;
    const anon = w.client();
    const r = await anon.get(`/api/shared/${link.token}/features?bbox=130,32,131,33`);
    expect(r.status).toBe(200);
    expect(r.body.features[0].properties.name).toBe('熊本城');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(JSON.stringify(w.db.prepare('SELECT * FROM layer_links').all())).not.toContain(link.token);
    expectApiError(await anon.get(`/api/shared/${link.token}x/features`), 404);
    expectApiError(await anon.get('/api/shared/zzzz/features'), 404);
    expectApiError(await anon.get(`/api/layers/${w.layerId}/features`), 401); // リンクでは他の API は使えない
    expect((await w.owner.delete(`/api/layers/${w.layerId}/links/${link.id}`)).status).toBe(204);
    expectApiError(await anon.get(`/api/shared/${link.token}/features`), 404);
    expectApiError(await w.owner.delete(`/api/layers/${w.layerId}/links/${link.id}`), 404);
  });
  it('期限切れ・レイヤー削除で無効。有効期間の上限', async () => {
    let t = new Date('2026-11-09T00:00:00Z');
    const w = await world({ now: () => t });
    const l1 = (await w.owner.post(`/api/layers/${w.layerId}/links`, { ttlHours: 1 })).body.link;
    const l2 = (await w.owner.post(`/api/layers/${w.layerId}/links`, { ttlHours: 48 })).body.link;
    const anon = w.client();
    expect((await anon.get(`/api/shared/${l1.token}/features`)).status).toBe(200);
    t = new Date('2026-11-09T01:00:01Z');
    expectApiError(await anon.get(`/api/shared/${l1.token}/features`), 404);
    expect((await anon.get(`/api/shared/${l2.token}/features`)).status).toBe(200);
    t = new Date('2026-11-09T01:05:00Z'); // JWT(15 分)が切れているので入り直す
    const owner = await w.login('owner@example.com');
    expect((await owner.delete(`/api/layers/${w.layerId}`)).status).toBe(204);
    expectApiError(await anon.get(`/api/shared/${l2.token}/features`), 404);
    for (const h of [0, -1, 24 * 30 + 1]) expectApiError(await owner.post(`/api/layers/${w.layerId}/links`, { ttlHours: h }), 422);
  });
  it('未認証の入口は IP 単位で回数を制限する(総当たり対策)', async () => {
    const w = await world({ rate: { shared: 3 } });
    const anon = w.client();
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await anon.get('/api/shared/guess/features')).status);
    expect(codes).toEqual([404, 404, 404, 429, 429]);
  });
});

describe('出力と集計', () => {
  it('エクスポートは GeoJSON として再取り込みでき、統計は面積・長さ・範囲を返す', async () => {
    const w = await world();
    await w.owner.post(`/api/layers/${w.layerId}/import`, { type: 'FeatureCollection', features: [point(KUMAMOTO_CASTLE), square(KUMAMOTO_CASTLE, 0.01), { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[130.7, 32.8], [130.7, 32.81]] } }] });
    const ex = await w.owner.get(`/api/layers/${w.layerId}/export`);
    expect(ex.headers.get('content-type')).toContain('application/geo+json');
    expect(ex.headers.get('content-disposition')).toContain('attachment');
    const other = (await w.owner.post('/api/layers', { name: '複製' })).body.layer.id as string;
    expect((await w.owner.post(`/api/layers/${other}/import`, ex.body)).body.imported).toBe(3);
    const st = (await w.owner.get(`/api/layers/${w.layerId}/stats`)).body;
    expect(st.count).toBe(3);
    expect(st.byType).toEqual({ Point: 1, Polygon: 1, LineString: 1 });
    expect(st.areaSquareMeters).toBeGreaterThan(3_500_000); // 0.02 度四方 ≒ 1.86km × 2.22km ≒ 4.1km²
    expect(st.areaSquareMeters).toBeLessThan(4_500_000);
    expect(st.lengthMeters).toBeGreaterThan(1100);
    expect(st.lengthMeters).toBeLessThan(1120);
    expect(st.bbox).toEqual([130.6958, 32.7964, 130.7158, 32.8164]);
    expect((await w.owner.get(`/api/layers/${other}/stats`)).body.count).toBe(3);
    const empty = (await w.owner.post('/api/layers', { name: '空' })).body.layer.id as string;
    expect((await w.owner.get(`/api/layers/${empty}/stats`)).body).toMatchObject({ count: 0, bbox: null, center: null });
  });
});
