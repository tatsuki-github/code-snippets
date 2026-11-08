import { describe, expect, it } from 'vitest';
import { baseRows, csv, world, type FeedRow } from './helpers';
import { priceLine, DEFAULT_RULES } from '../src/pricing';

describe('価格フィードの取り込み', () => {
  it('初回は全件が追加。見出しの別名・¥・カンマ・全角の価格・Shift_JIS を読み取り、承認で商品と価格履歴に反映される', async () => {
    const w = await world();
    const up = await w.upload([['m-001', 'モニター 27型', 'monitor', '￥24,800'], ['M-002', 'キーボード', 'keyboard', '３，５００円']]);
    expect(up.status).toBe(201);
    expect(up.body.feed.summary).toEqual({ added: 2, changed: 0, removed: 0, unchanged: 0 });
    expect(up.body.feed.blocked).toBe(false);
    expect((await w.c.ap1.post(`/api/feeds/${up.body.feed.id}/approve`, {})).status).toBe(200);
    const list = (await w.c.app.get('/api/products?category=monitor')).body.products;
    expect(list).toEqual([expect.objectContaining({ sku: 'M-001', name: 'モニター 27型', price: 24_800 })]);
    expect((await w.c.app.get('/api/products/m-002/history')).body.history).toHaveLength(1);
  });
  it('同じファイルの二重取り込みは 409(却下したファイルは出し直せる)', async () => {
    const w = await world();
    const file = csv(baseRows(3));
    const a = await w.upload(file);
    const dup = await w.upload(file);
    expect(dup.status).toBe(409);
    expect(dup.body.error.details.feedId).toBe(a.body.feed.id);
    await w.c.ap1.post(`/api/feeds/${a.body.feed.id}/reject`, {});
    expect((await w.upload(file)).status).toBe(201);
  });
  it('エラー(価格が 0・読めない・重複・商品コードなし)は blocked で承認できない。行番号つきで返る', async () => {
    const w = await world();
    const up = await w.upload([['A-1', 'a', 'x', 1000], ['A-2', 'b', 'x', 0], ['A-3', 'c', 'x', '未定'], ['A-1', 'dup', 'x', 2000], ['', 'nosku', 'x', 100]]);
    const f = up.body.feed;
    expect(f.blocked).toBe(true);
    expect(f.anomalies.map((a: { kind: string; key: string }) => `${a.kind}:${a.key}`).sort()).toEqual(['duplicate_key:A-1', 'invalid_price:A-2', 'invalid_price:A-3']);
    expect(f.rowIssues.errors).toEqual([{ row: 6, message: '商品コードがありません' }]);
    const r = await w.c.ap1.post(`/api/feeds/${f.id}/approve`, { acknowledge: true, reason: 'ok' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('blocked');
    expect((await w.c.app.get('/api/products')).body.products).toEqual([]);
  });
  it('警告(急変・桁違い)は acknowledge と理由が無いと承認できず、承認したときの理由が記録される', async () => {
    const w = await world();
    await w.load(baseRows(20));
    const rows = baseRows(20);
    rows[4] = [rows[4]![0], rows[4]![1], 'monitor', 2_400_000]; // 22,000 → 2,400,000(桁違い)
    rows[5] = [rows[5]![0], rows[5]![1], 'monitor', 40_000];    // 22,500 → 40,000(+77%)
    const up = await w.upload(rows);
    expect(up.body.feed.anomalies.map((a: { kind: string }) => a.kind).sort()).toEqual(['jump', 'jump', 'outlier']);
    expect(up.body.feed.blocked).toBe(false);
    const no = await w.c.ap1.post(`/api/feeds/${up.body.feed.id}/approve`, {});
    expect(no.status).toBe(422);
    expect(no.body.error.code).toBe('ack_required');
    expect((await w.c.ap1.post(`/api/feeds/${up.body.feed.id}/approve`, { acknowledge: true, reason: ' ' })).status).toBe(422);
    const ok = await w.c.ap1.post(`/api/feeds/${up.body.feed.id}/approve`, { acknowledge: true, reason: '仕入先に電話で確認済み' });
    expect(ok.status).toBe(200);
    expect(ok.body.feed.ackReason).toBe('仕入先に電話で確認済み');
    expect(w.db.prepare("SELECT new_values FROM audit_log WHERE table_name = 'feeds' ORDER BY id DESC LIMIT 1").get()).toEqual({ new_values: expect.stringContaining('仕入先に電話で確認済み') });
  });
  it('ファイルが途中で切れている(前回の 20% 超が消える)ときは blocked。取り扱い停止は削除でなく active=0 で履歴を残す', async () => {
    const w = await world();
    await w.load(baseRows(20));
    const cut = await w.upload(baseRows(10));
    expect(cut.body.feed.blocked).toBe(true);
    expect(cut.body.feed.anomalies.map((a: { kind: string }) => a.kind)).toEqual(['mass_removal']);
    await w.c.ap1.post(`/api/feeds/${cut.body.feed.id}/reject`, {});
    const small = await w.load(baseRows(18)); // 10% の入れ替わりは通常の範囲
    expect(w.db.prepare("SELECT COUNT(*) AS n FROM products WHERE active = 0").get()).toEqual({ n: 2 });
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM products').get()).toEqual({ n: 20 });
    expect(small).toBeTruthy();
  });
  it('職務分掌: 取り込んだ本人は承認できない。権限のない人は取り込めない', async () => {
    const w = await world();
    const up = await w.c.admin.request('POST', '/api/feeds?supplier=a', csv(baseRows(3)), { 'content-type': 'text/csv' });
    expect(up.status).toBe(201);
    expect((await w.c.admin.post(`/api/feeds/${up.body.feed.id}/approve`, {})).status).toBe(403);
    expect((await w.upload(baseRows(2), 'a', w.c.app)).status).toBe(403);
  });
  it('取り込み後に別の取り込みが反映されていたら、古い差分は反映できず 409(却下して取り込み直す)', async () => {
    const w = await world();
    const a = await w.upload(baseRows(3));
    const b = await w.upload(baseRows(4));
    expect((await w.c.ap1.post(`/api/feeds/${a.body.feed.id}/approve`, {})).status).toBe(200);
    const r = await w.c.ap1.post(`/api/feeds/${b.body.feed.id}/approve`, {});
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('stale_feed');
  });
  it('壊れたファイル・空ファイルは 422、価格の履歴は追記専用', async () => {
    const w = await world();
    expect((await w.upload(new Uint8Array(0))).status).toBe(422);
    await w.load(baseRows(3));
    expect(() => w.db.prepare('UPDATE price_history SET price = 1').run()).toThrow(/append-only/);
    expect(() => w.db.prepare('DELETE FROM price_history').run()).toThrow(/append-only/);
  });
});

describe('査定ルール', () => {
  it('状態・経過・数量・顧客区分・丸めの順に適用し、各段階の説明(before/after)が残る', () => {
    const p = priceLine(DEFAULT_RULES, { marketPrice: 20_000, condition: 'B', ageMonths: 12, qty: 10, tier: 'retail' });
    // 20,000 → B(85%) 17,000 → 12か月(-12%) 14,960 → 数量10点(-3%) 14,511 → retail(+15%) 16,688 → 10円単位 16,690
    expect(p.steps.map((s) => [s.rule, s.after])).toEqual([['market', 20_000], ['condition', 17_000], ['aging', 14_960], ['volume', 14_511], ['tier', 16_688], ['rounding', 16_690]]);
    expect(p.unitPrice).toBe(16_690);
    expect(p.total).toBe(166_900);
  });
  it('経過の減価は下限で止まり、最低価格を下回らない。未知の状態ランク・区分は例外', () => {
    expect(priceLine(DEFAULT_RULES, { marketPrice: 20_000, condition: 'A', ageMonths: 600, qty: 1, tier: 'partner' }).steps.find((s) => s.rule === 'aging')!.after).toBe(10_000);
    const cheap = priceLine(DEFAULT_RULES, { marketPrice: 100, condition: 'C', ageMonths: 100, qty: 1, tier: 'partner' });
    expect(cheap.unitPrice).toBe(100);
    expect(cheap.steps.at(-1)!.rule).toBe('floor');
    expect(() => priceLine(DEFAULT_RULES, { marketPrice: 1000, condition: 'Z', ageMonths: 0, qty: 1, tier: 'retail' })).toThrow(RangeError);
    expect(() => priceLine(DEFAULT_RULES, { marketPrice: 1000, condition: 'A', ageMonths: 0, qty: 1, tier: 'vip' })).toThrow(RangeError);
  });
  it('丸めは銀行丸め(halfEven)で偏らない: 10 円単位で 5 円ちょうどは偶数側', () => {
    const r = { ...DEFAULT_RULES, tierMarkupBp: { retail: 0 }, conditionBp: { A: 10_000 }, volume: [] };
    expect([10_005, 10_015, 10_025].map((m) => priceLine(r, { marketPrice: m, condition: 'A', ageMonths: 0, qty: 1, tier: 'retail' }).unitPrice)).toEqual([10_000, 10_020, 10_020]);
  });
  it('ルールの登録は管理者のみ。範囲外の値(掛け率 1000%)は 422。見積には発行時点の最新版が使われ版番号が残る', async () => {
    const w = await world();
    await w.load(baseRows(3));
    expect((await w.c.app.post('/api/rulesets', DEFAULT_RULES)).status).toBe(403);
    expect((await w.c.admin.post('/api/rulesets', { ...DEFAULT_RULES, conditionBp: { A: 1_000_000 } })).status).toBe(422);
    expect((await w.c.admin.post('/api/rulesets', { ...DEFAULT_RULES, tierMarkupBp: {} })).status).toBe(422);
    const q1 = (await w.quote([{ sku: 'M-001' }])).body.quote;
    expect(q1.rulesetVersion).toBe(1);
    expect((await w.c.admin.post('/api/rulesets', { ...DEFAULT_RULES, tierMarkupBp: { retail: 2_000, partner: 800 } })).body.version).toBe(2);
    const q2 = (await w.quote([{ sku: 'M-001' }])).body.quote;
    expect(q2.rulesetVersion).toBe(2);
    expect(q2.lines[0].unitPrice).toBeGreaterThan(q1.lines[0].unitPrice);
    expect(() => w.db.prepare("UPDATE rulesets SET rules = '{}'").run()).toThrow(/immutable/);
  });
});

describe('見積', () => {
  it('相場から査定し、番号と有効期限、行ごとの説明が付く。取り扱いのない商品は 422(一覧つき)', async () => {
    const w = await world();
    await w.load(baseRows(3));
    const r = await w.quote([{ sku: 'm-002', qty: 2, condition: 'B', ageMonths: 6 }]);
    expect(r.status).toBe(201);
    const q = r.body.quote;
    expect(q.number).toBe('Q-202611-00001');
    expect(q.lines[0]).toMatchObject({ sku: 'M-002', marketPrice: 20_500, qty: 2 });
    expect(q.lines[0].steps[0]).toEqual({ rule: 'market', label: '相場', before: 20_500, after: 20_500 });
    expect(q.total).toBe(q.lines[0].unitPrice * 2);
    expect(q.validUntil).toBe('2026-11-16T01:00:00.000Z');
    const bad = await w.quote([{ sku: 'M-001' }, { sku: 'ZZZ-9' }, { sku: 'ZZZ-8' }]);
    expect(bad.status).toBe(422);
    expect(bad.body.error.details.unknown).toEqual(['ZZZ-9', 'ZZZ-8']);
  });
  it('取り扱い停止になった商品は見積できない。相場が 7 日以上更新されていないと警告が付く', async () => {
    const w = await world();
    await w.load(baseRows(20));
    w.clock.advance(8 * w.day);
    const q = (await w.quote([{ sku: 'M-001' }])).body.quote;
    expect(q.warnings).toEqual([{ sku: 'M-001', kind: 'price_stale', message: '相場が 8 日更新されていません' }]);
    await w.load(baseRows(18));
    expect((await w.quote([{ sku: 'M-020' }])).status).toBe(422);
  });
  it('確定: 有効期限内で相場が変わっていなければ確定できる。期限切れは 409、相場が変わっていたら差分つきで 409', async () => {
    const w = await world();
    await w.load(baseRows(3));
    const q = (await w.quote([{ sku: 'M-001' }])).body.quote;
    const ok = await w.c.app.post(`/api/quotes/${q.id}/accept`);
    expect(ok.status).toBe(200);
    expect(ok.body.quote.status).toBe('accepted');
    expect((await w.c.app.post(`/api/quotes/${q.id}/accept`)).status).toBe(409);

    const q2 = (await w.quote([{ sku: 'M-001' }, { sku: 'M-002' }])).body.quote;
    const rows = baseRows(3); rows[1] = [rows[1]![0], rows[1]![1], 'monitor', 21_000];
    await w.load(rows);
    const drift = await w.c.app.post(`/api/quotes/${q2.id}/accept`);
    expect(drift.status).toBe(409);
    expect(drift.body.error.code).toBe('price_changed');
    expect(drift.body.error.details).toEqual([{ sku: 'M-002', was: 20_500, now: 21_000 }]);

    const q3 = (await w.quote([{ sku: 'M-001' }])).body.quote;
    w.clock.advance(8 * w.day);
    const late = await w.c.app.post(`/api/quotes/${q3.id}/accept`);
    expect(late.body.error.code).toBe('expired');
  });
  it('100 万円以上は承認者が確定する。作成者本人(承認者でも)は不可。キャンセルすると確定できない', async () => {
    const w = await world();
    await w.load([['P-1', '高額機器', 'server', 900_000]]);
    const big = (await w.quote([{ sku: 'P-1', qty: 2 }])).body.quote;
    expect(big.total).toBeGreaterThanOrEqual(1_000_000);
    expect((await w.c.app.post(`/api/quotes/${big.id}/accept`)).status).toBe(403);
    expect((await w.c.ap1.post(`/api/quotes/${big.id}/accept`)).status).toBe(200);
    const own = (await w.c.ap2.post('/api/quotes', { customer: 'x', tier: 'retail', items: [{ sku: 'P-1', qty: 2, condition: 'A', ageMonths: 0 }] }));
    expect(own.status).toBe(403); // 承認者は見積を作る役ではない
    const small = (await w.quote([{ sku: 'P-1' }])).body.quote;
    expect((await w.c.app.post(`/api/quotes/${small.id}/cancel`)).status).toBe(200);
    expect((await w.c.app.post(`/api/quotes/${small.id}/accept`)).status).toBe(409);
  });
  it('入力の検証: 数量 0・状態が小文字・区分に大文字は 422', async () => {
    const w = await world();
    await w.load(baseRows(3));
    for (const item of [{ sku: 'M-001', qty: 0, condition: 'A', ageMonths: 0 }, { sku: 'M-001', qty: 1, condition: 'a', ageMonths: 0 }, { sku: 'M-001', qty: 1, condition: 'A', ageMonths: -1 }])
      expect((await w.c.app.post('/api/quotes', { customer: 'x', tier: 'retail', items: [item] })).status).toBe(422);
    expect((await w.c.app.post('/api/quotes', { customer: 'x', tier: 'Retail', items: [{ sku: 'M-001', qty: 1, condition: 'A', ageMonths: 0 }] })).status).toBe(422);
    expect((await w.c.app.post('/api/quotes', { customer: 'x', tier: 'vip', items: [{ sku: 'M-001', qty: 1, condition: 'A', ageMonths: 0 }] })).status).toBe(422);
  });
});
