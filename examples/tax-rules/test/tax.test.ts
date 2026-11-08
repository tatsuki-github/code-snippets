import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('取引日の版で計算する', () => {
  it('税率は請求日ではなく取引日で決まる(2019-09-30 は 8%、2019-10-01 は 10%)。使った版が結果に残る', async () => {
    const w = await world();
    const a = await w.invoice('2019-09-30'), b = await w.invoice('2019-10-01');
    expect([a.tax, b.tax]).toEqual([8_000, 10_000]);
    expect(a.paramsUsed).toEqual([{ kind: 'consumption', validFrom: '2014-04-01' }]);
    expect(b.paramsUsed).toEqual([{ kind: 'consumption', validFrom: '2019-10-01' }]);
    expect(a.number).toBe('CALC-202611-00001');
  });
  it('軽減税率・非課税の混在、税率ごとに 1 回だけ端数処理', async () => {
    const w = await world();
    const r = await w.invoice('2026-11-01', [{ amount: 1999, category: 'standard' }, { amount: 1999, category: 'standard' }, { amount: 1000, category: 'reduced' }, { amount: 500, category: 'exempt' }]);
    expect(r.byRate.map((x: { rate: number; tax: number }) => [x.rate, x.tax])).toEqual([[10, 399], [8, 80], [0, 0]]);
    expect(r.total).toBe(1999 * 2 + 1000 + 500 + 399 + 80);
  });
  it('設定が無い日付(最初の施行日より前)は 422。0% で黙って計算しない', async () => {
    const w = await world();
    expect((await w.c.acct.post('/api/calc/invoice', { tenant: 'a', supplyDate: '2000-01-01', lines: [{ amount: 100, category: 'standard' }] })).status).toBe(422);
    expect((await w.c.acct.post('/api/calc/invoice', { tenant: 'a', supplyDate: '2026-02-30', lines: [{ amount: 100, category: 'standard' }] })).status).toBe(422);
  });
  it('月額料金が月の途中で改正をまたぐ場合は日数で按分し、区間ごとの税率で計算(合計は元の金額と一致)', async () => {
    const w = await world();
    const id = await w.propose('consumption', '2027-04-01', w.RATE12);
    const r0 = (await w.c.acct.post('/api/calc/subscription', { tenant: 'acme', from: '2027-03-15', to: '2027-04-14', amount: 31_000, category: 'standard' })).body;
    expect(r0.segments.map((s: { rate: number }) => s.rate)).toEqual([10]); // 提案の段階では旧制度で計算される(区間は 1 つ)
    await w.c.ap1.post(`/api/proposals/${id}/approve`, { impactHash: (await w.c.ap1.get(`/api/proposals/${id}/impact`)).body.impactHash });
    const r = (await w.c.acct.post('/api/calc/subscription', { tenant: 'acme', from: '2027-03-15', to: '2027-04-14', amount: 31_000, category: 'standard' })).body;
    expect(r.segments.map((s: { days: number; rate: number; amount: number }) => [s.days, s.rate, s.amount])).toEqual([[17, 10, 17_000], [14, 12, 14_000]]);
    expect(r.subtotal).toBe(31_000);
    expect(r.tax).toBe(1_700 + 1_680);
    expect(r.paramsUsed).toHaveLength(2);
  });
  it('社会保険料: 被保険者の負担は 50 銭以下切り捨て・50 銭超切り上げ、事業主は総額との差', async () => {
    const w = await world();
    // 標準報酬月額 300,000 × 9.91% = 29,730 → 折半 14,865。厚生年金 18.30% = 54,900 → 27,450
    const r = (await w.c.acct.post('/api/calc/insurance', { tenant: 'acme', month: '2026-11', remuneration: 300_000 })).body;
    expect(r.health).toEqual({ total: 29_730, employee: 14_865, employer: 14_865 });
    expect(r.employee).toBe(14_865 + 27_450);
    // ちょうど 50 銭: 標準報酬月額 110,000 × 9.91% = 10,901 → 折半 5,450.5。被保険者は 50 銭以下切り捨てで 5,450、事業主は残りの 5,451
    const half = (await w.c.acct.post('/api/calc/insurance', { tenant: 'acme', month: '2026-11', remuneration: 110_000 })).body;
    expect(half.health).toEqual({ total: 10_901, employee: 5_450, employer: 5_451 });
    // 50 銭を超える端数は切り上げ: 200,100 × 9.91% / 2 = 9,914.955 → 9,915
    const odd = (await w.c.acct.post('/api/calc/insurance', { tenant: 'acme', month: '2026-11', remuneration: 200_100 })).body;
    expect(odd.health.employee).toBe(9_915);
    expect(odd.health.employee + odd.health.employer).toBe(odd.health.total);
    expect((await w.c.acct.post('/api/calc/insurance', { tenant: 'acme', month: '2025-02', remuneration: 300_000 })).status).toBe(422); // 料率の設定より前の月
  });
  it('権限: 承認者は計算できず、会計担当は改正を承認できない', async () => {
    const w = await world();
    expect((await w.c.ap1.post('/api/calc/invoice', { tenant: 'a', supplyDate: '2026-11-01', lines: [{ amount: 100, category: 'standard' }] })).status).toBe(403);
    const id = await w.propose('consumption', '2027-04-01', w.RATE12);
    expect((await w.c.acct.post(`/api/proposals/${id}/approve`, { impactHash: 'x' })).status).toBe(403);
  });
});

describe('改正の提案 → 影響の確認 → 承認', () => {
  it('不正な値(税率 150、軽減が標準を上回る、丸め方の誤り)は 422。施行日が既存と同じなら 409', async () => {
    const w = await world();
    for (const value of [{ standard: 150, reduced: 8, rounding: 'floor' }, { standard: 8, reduced: 10, rounding: 'floor' }, { standard: 10, reduced: 8, rounding: 'bogus' }, { standard: 10.5, reduced: 8, rounding: 'floor' }, {}])
      expect((await w.c.acct.post('/api/proposals', { kind: 'consumption', validFrom: '2027-04-01', value, source: 'x' })).status).toBe(422);
    expect((await w.c.acct.post('/api/proposals', { kind: 'consumption', validFrom: '2019-10-01', value: w.RATE12, source: 'x' })).status).toBe(409);
    expect((await w.c.acct.post('/api/proposals', { kind: 'insurance', validFrom: '2027-03-01', value: { health: 5000, pension: 1 }, source: 'x' })).status).toBe(422);
  });
  it('影響の確認: 施行日以降を対象にした既存の計算(将来日付の見積を含む)のうち、結果が変わるものだけが差額つきで出る。DB は変わらない', async () => {
    const w = await world();
    const future = await w.invoice('2027-05-10', [{ amount: 200_000, category: 'standard' }], 'acme');
    await w.invoice('2027-05-10', [{ amount: 50_000, category: 'reduced' }], 'beta'); // 軽減税率のみ → 変わらない
    await w.invoice('2026-12-01', [{ amount: 100_000, category: 'standard' }], 'acme');  // 施行日より前 → 対象外
    await w.invoice('2027-05-10', [{ amount: 100_000, category: 'standard' }], 'beta');
    const id = await w.propose('consumption', '2027-04-01', w.RATE12);
    const im = (await w.c.ap1.get(`/api/proposals/${id}/impact`)).body;
    expect(im.retroactive).toBe(false);
    expect(im.changes.map((c: { delta: number }) => c.delta)).toEqual([4_000, 2_000]);
    expect(im.byTenant).toEqual({ acme: { count: 1, delta: 4_000 }, beta: { count: 1, delta: 2_000 } });
    expect(im.changes[0]).toMatchObject({ number: future.number, beforeTotal: 220_000, afterTotal: 224_000 });
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM params').get()).toEqual({ n: 3 });
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM adjustments').get()).toEqual({ n: 0 });
  });
  it('承認すると版が追加され、影響のあった計算に差額の調整が記録される。元の計算は書き換わらず、過去の計算は同じ結果で再現できる', async () => {
    const w = await world();
    const future = await w.invoice('2027-05-10', [{ amount: 200_000, category: 'standard' }]);
    const past = await w.invoice('2026-11-01');
    const id = await w.propose('consumption', '2027-04-01', w.RATE12);
    const hash = (await w.c.ap1.get(`/api/proposals/${id}/impact`)).body.impactHash;
    const ok = await w.c.ap1.post(`/api/proposals/${id}/approve`, { impactHash: hash });
    expect(ok.body).toEqual({ status: 'approved', adjusted: 1, retroactive: false });
    const calc = (await w.c.acct.get(`/api/calcs/${future.id}`)).body.calc;
    expect(calc.result.total).toBe(220_000); // 元の結果はそのまま
    expect(calc.adjustments).toEqual([{ proposalId: id, beforeTotal: 220_000, afterTotal: 224_000, delta: 4_000 }]);
    expect((await w.c.acct.get(`/api/calcs/${past.id}/verify`)).body.reproducible).toBe(true);
    expect((await w.c.acct.get(`/api/calcs/${future.id}/verify`)).body.reproducible).toBe(true); // 計算時点の版だけで再計算するので一致する
    expect((await w.c.acct.get('/api/params/consumption/at?date=2027-04-01')).body.version.value.standard).toBe(12);
    expect((await w.c.acct.get('/api/params/consumption/at?date=2027-03-31')).body.version.value.standard).toBe(10);
    expect((await w.invoice('2027-06-01')).tax).toBe(12_000);
  });
  it('職務分掌: 提案者本人は承認できない(admin でも)。二重承認・却下済みの承認は 409', async () => {
    const w = await world();
    const id = await w.propose('consumption', '2027-04-01', w.RATE12);
    const hash = (await w.c.ap1.get(`/api/proposals/${id}/impact`)).body.impactHash;
    const own = await w.c.admin.post('/api/proposals', { kind: 'insurance', validFrom: '2027-03-01', value: { health: 1000, pension: 1830 }, source: 's' });
    expect((await w.c.admin.post(`/api/proposals/${own.body.id}/approve`, { impactHash: 'x' })).status).toBe(403);
    expect((await w.c.ap1.post(`/api/proposals/${id}/approve`, { impactHash: hash })).status).toBe(200);
    expect((await w.c.ap2.post(`/api/proposals/${id}/approve`, { impactHash: hash })).status).toBe(409);
    const id2 = await w.propose('consumption', '2028-04-01', w.RATE12);
    expect((await w.c.ap1.post(`/api/proposals/${id2}/reject`, { reason: '要件不足' })).status).toBe(200);
    expect((await w.c.ap1.post(`/api/proposals/${id2}/approve`, { impactHash: 'x' })).status).toBe(409);
  });
  it('確認後に新しい計算が増えて影響が変わったら、古い確認結果での承認は 409(再確認が必要)', async () => {
    const w = await world();
    await w.invoice('2027-05-10');
    const id = await w.propose('consumption', '2027-04-01', w.RATE12);
    const hash = (await w.c.ap1.get(`/api/proposals/${id}/impact`)).body.impactHash;
    await w.invoice('2027-06-10'); // 確認のあとに増えた
    const r = await w.c.ap1.post(`/api/proposals/${id}/approve`, { impactHash: hash });
    expect(r.status).toBe(409);
    expect(r.body.error?.code ?? r.body.code).toBe('stale_impact');
    const fresh = (await w.c.ap1.get(`/api/proposals/${id}/impact`)).body;
    expect(fresh.changes).toHaveLength(2);
    expect((await w.c.ap1.post(`/api/proposals/${id}/approve`, { impactHash: fresh.impactHash })).status).toBe(200);
  });
  it('遡及(施行日が今日以前)は allowRetroactive を明示しないと承認できない。承認すると過去の計算に調整が付く', async () => {
    const w = await world();
    const old = await w.invoice('2026-11-02');
    const id = await w.propose('consumption', '2026-11-01', { standard: 11, reduced: 8, rounding: 'floor' });
    const im = (await w.c.ap1.get(`/api/proposals/${id}/impact`)).body;
    expect(im.retroactive).toBe(true);
    expect((await w.c.ap1.post(`/api/proposals/${id}/approve`, { impactHash: im.impactHash })).status).toBe(422);
    const ok = await w.c.ap1.post(`/api/proposals/${id}/approve`, { impactHash: im.impactHash, allowRetroactive: true });
    expect(ok.body).toMatchObject({ status: 'approved', adjusted: 1, retroactive: true });
    expect((await w.c.acct.get(`/api/calcs/${old.id}`)).body.calc.adjustments[0].delta).toBe(1_000);
  });
  it('2 回目の改正の影響は「前回の調整後」との差で数える(差額の二重計上をしない)', async () => {
    const w = await world();
    const c = await w.invoice('2028-06-01');
    const a = await w.propose('consumption', '2027-04-01', w.RATE12);
    await w.c.ap1.post(`/api/proposals/${a}/approve`, { impactHash: (await w.c.ap1.get(`/api/proposals/${a}/impact`)).body.impactHash });
    const b = await w.propose('consumption', '2028-04-01', { standard: 13, reduced: 8, rounding: 'floor' });
    const im = (await w.c.ap1.get(`/api/proposals/${b}/impact`)).body;
    expect(im.changes).toHaveLength(1);
    expect(im.changes[0]).toMatchObject({ beforeTotal: 112_000, afterTotal: 113_000 }); // 前回の 12% 適用後(112,000)→ 13%(113,000)。10% 時点の 110,000 からではない
    await w.c.ap1.post(`/api/proposals/${b}/approve`, { impactHash: im.impactHash });
    const calc = (await w.c.acct.get(`/api/calcs/${c.id}`)).body.calc;
    expect(calc.adjustments.map((x: { delta: number }) => x.delta)).toEqual([2_000, 1_000]);
  });
  it('影響の CSV: BOM つきで、テナント名の先頭が = でも式として実行されない', async () => {
    const w = await world();
    await w.invoice('2027-05-10', [{ amount: 100_000, category: 'standard' }], '=HYPERLINK("http://x")');
    const id = await w.propose('consumption', '2027-04-01', w.RATE12);
    const res = await w.c.ap1.get(`/api/proposals/${id}/impact.csv`);
    const bytes = new Uint8Array(await res.raw.clone().arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("'=HYPERLINK");
  });
  it('版と計算と調整は追記専用(DB のトリガーが更新・削除を拒否)', async () => {
    const w = await world();
    const c = await w.invoice('2027-05-10');
    expect(() => w.db.prepare("UPDATE params SET source = 'x'").run()).toThrow(/append-only/);
    expect(() => w.db.prepare('DELETE FROM params').run()).toThrow(/append-only/);
    expect(() => w.db.prepare("UPDATE calcs SET tenant = 'z'").run()).toThrow(/immutable/);
    expect(() => w.db.prepare('DELETE FROM calcs WHERE id = ?').run(c.id)).toThrow(/immutable/);
  });
});
