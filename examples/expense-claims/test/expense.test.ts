import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { receipt, world } from './helpers';

const T = 'T7000012050002';
const train = { category: 'train_bus', description: '新幹線', amount: 1200, rate: 10 };
const taxi = { category: 'taxi', description: 'タクシー', vendor: 'A交通', amount: 3300, rate: 10, invoiceNo: T, receiptSha256: receipt(1) };
const taxiBig = { ...taxi, amount: 11000 }; // 1 万円以上(少額特例の対象外)
const meal = { category: 'meal', description: '打ち合わせの会食', vendor: 'レストラン', amount: 12000, rate: 10, attendees: 2, receiptSha256: receipt(2) };

describe('申請から支払いまで', () => {
  it('明細の控除判定・承認・支払い・仕訳・改ざん検知の記録が通る', async () => {
    const w = await world();
    await w.register();
    const id = await w.submitted(w.e1, [train, taxi, meal]);
    const sub = (await w.e1.get(`/api/claims/${id}`)).body;
    expect(sub).toMatchObject({ number: 'EXP-202611-0001', status: 'submitted', total: 16500 });
    const by = (cat: string) => sub.lines.find((l: any) => l.category === cat);
    expect(by('train_bus')).toMatchObject({ basis: 'book_only', tax: 109, deductible: 109, account: '旅費交通費' });
    expect(by('taxi')).toMatchObject({ basis: 'qualified', tax: 300, deductible: 300 });
    expect(by('meal')).toMatchObject({ basis: 'transitional', pct: 70, tax: 1090, deductible: 763, account: '交際費' }); // 12000÷2=6000/人 > 5000

    expect((await w.ap.post(`/api/claims/${id}/approve`, { note: 'OK' })).body.status).toBe('approved');
    const pay = await w.ac.post('/api/payments', { claimIds: [id], payDate: '2026-11-25' }, { 'idempotency-key': 'k1' });
    expect(pay.status).toBe(201); expect(pay.body).toMatchObject({ total: 16500, items: [{ number: 'EXP-202611-0001', net: 16500, refund: false }] });
    expect((await w.e1.get(`/api/claims/${id}`)).body.status).toBe('paid');

    // 仕訳(税抜経理): 借方 = 貸方、控除対象外消費税 = 1090 - 763 = 327
    const rows = parseCsv((await (await w.ac.get('/api/journal.csv?month=2026-11')).raw.text()).replace(/^﻿/, ''));
    const amt = (r: string[], kind: string) => (r[2] === kind ? Number(r[4]) : 0);
    const approval = rows.filter((r) => r[0] === '2026-11-09' && r[1] === 'EXP-202611-0001');
    expect(approval.find((r) => r[3] === '交際費')![4]).toBe('10910');
    expect(approval.find((r) => r[3] === '旅費交通費')![4]).toBe('4091'); // (1200-109)+(3300-300)
    expect(approval.find((r) => r[3] === '仮払消費税')![4]).toBe('1172'); // 109+300+763
    expect(approval.find((r) => r[3] === '控除対象外消費税')![4]).toBe('327');
    expect(approval.reduce((s, r) => s + amt(r, '借方'), 0)).toBe(16500); expect(approval.reduce((s, r) => s + amt(r, '貸方'), 0)).toBe(16500);
    const payRows = rows.filter((r) => r[0] === '2026-11-25');
    expect(payRows.reduce((s, r) => s + amt(r, '借方'), 0)).toBe(payRows.reduce((s, r) => s + amt(r, '貸方'), 0));

    expect((await w.ac.get('/api/ledger/verify')).body).toMatchObject({ ok: true, count: 3 }); // 申請・承認・支払い
    const csv = await (await w.ac.get(`/api/payments/${pay.body.batchId}/csv`)).raw.text();
    expect(csv).toContain('EXP-202611-0001'); expect(csv).toContain('16500');
  });

  it('記録を書き換えられても、ハッシュのつながりの検証で見つかる', async () => {
    const w = await world();
    const id = await w.submitted(w.e1, [train]);
    await w.ap.post(`/api/claims/${id}/approve`);
    w.db.exec('DROP TRIGGER event_log_no_update'); // DB の管理者がトリガーを外して書き換えた想定
    w.db.exec("UPDATE event_log SET payload = '{\"total\":1}' WHERE seq = 1");
    expect((await w.ac.get('/api/ledger/verify')).body).toMatchObject({ ok: false, brokenAt: 1, reason: 'hash_mismatch' });
    expect((await w.e1.get('/api/ledger/verify')).status).toBe(403);
  });
});

describe('明細の規則', () => {
  it('3,000 円以上は領収書が必要。帳簿のみで足りる日当・電車賃(3 万円未満)は不要', async () => {
    const w = await world();
    const id = await w.draft(w.e1, [{ category: 'supplies', description: '文具', amount: 3000, rate: 10 }, { category: 'per_diem', description: '日当', amount: 5000, rate: 10 }, train]);
    const r = await w.e1.post(`/api/claims/${id}/submit`);
    expect(r.status).toBe(422); expect(r.body.error.details.problems).toHaveLength(1); expect(r.body.error.details.problems[0].message).toContain('領収書');
    const ok = await w.draft(w.e1, [{ category: 'supplies', description: '文具', amount: 2999, rate: 10 }, { category: 'per_diem', description: '日当', amount: 5000, rate: 10 }, train, { category: 'train_bus', description: '新幹線(往復)', amount: 29999, rate: 10 }]);
    expect((await w.e1.post(`/api/claims/${ok}/submit`)).status).toBe(200);
    const lines = (await w.e1.get(`/api/claims/${ok}`)).body.lines;
    expect(lines.find((l: any) => l.amount === 2999)).toMatchObject({ basis: 'small_amount' }); // 税込 1 万円未満の少額特例
    expect(lines.find((l: any) => l.category === 'per_diem')).toMatchObject({ basis: 'book_only' });
  });
  it('3 万円以上の電車賃は帳簿のみの特例を使えず、領収書が必要', async () => {
    const w = await world();
    const id = await w.draft(w.e1, [{ category: 'train_bus', description: '海外の電車', amount: 30000, rate: 10 }]);
    expect((await w.e1.post(`/api/claims/${id}/submit`)).status).toBe(422);
  });
  it('飲食は参加人数が必要で、1 人 5,000 円以下なら会議費', async () => {
    const w = await world();
    const id = await w.draft(w.e1, [{ category: 'meal', description: '会議の昼食', amount: 10000, rate: 8, attendees: 2, receiptSha256: receipt(5) }]);
    expect((await w.e1.get(`/api/claims/${id}`)).body.lines[0]).toMatchObject({ account: '会議費', tax: 740 }); // 8%: 10000×8÷108
    const r = await w.e1.post(`/api/claims/${id}/lines`, { date: '2026-11-05', description: '会食', category: 'meal', amount: 9000, rate: 10 });
    expect(r.status).toBe(422);
  });
  it('日付: 未来・90 日より前は登録できない(境界)', async () => {
    const w = await world();
    const id = (await w.e1.post('/api/claims', { title: 't' })).body.id;
    const add = (date: string) => w.e1.post(`/api/claims/${id}/lines`, { date, category: 'other', description: 'x', amount: 500, rate: 10 });
    expect((await add('2026-11-10')).status).toBe(422);
    expect((await add('2026-11-09')).status).toBe(201);
    expect((await add('2026-08-11')).status).toBe(201);
    expect((await add('2026-08-10')).status).toBe(422);
    expect((await add('2026-02-30')).status).toBe(422);
  });
  it('税率・登録番号の形式の誤りは 422', async () => {
    const w = await world();
    const id = (await w.e1.post('/api/claims', { title: 't' })).body.id;
    const add = (extra: object) => w.e1.post(`/api/claims/${id}/lines`, { date: '2026-11-05', category: 'other', description: 'x', amount: 500, rate: 10, ...extra });
    expect((await add({ rate: 5 })).status).toBe(422);
    expect((await add({ invoiceNo: 'T123' })).status).toBe(422);
    expect((await add({ amount: 0 })).status).toBe(422);
  });
});

describe('二重申請', () => {
  it('同じ領収書の画像は 1 回だけ。同じ日・金額・取引先は警告', async () => {
    const w = await world();
    await w.draft(w.e1, [taxi]);
    const id2 = (await w.e2.post('/api/claims', { title: 'b' })).body.id;
    const dup = await w.e2.post(`/api/claims/${id2}/lines`, { date: '2026-11-05', category: 'taxi', description: 'x', amount: 3300, rate: 10, receiptSha256: receipt(1) });
    expect(dup.status).toBe(409);
    const soft = await w.e2.post(`/api/claims/${id2}/lines`, { date: '2026-11-05', category: 'taxi', description: 'x', vendor: 'a交通', amount: 3300, rate: 10, receiptSha256: receipt(9) });
    expect(soft.status).toBe(201); expect(soft.body.warnings[0]).toContain('同じ日・金額・取引先');
  });
  it('明細を消せば領収書は別の明細に使える', async () => {
    const w = await world();
    const id = await w.draft(w.e1, [taxi]);
    const line = (await w.e1.get(`/api/claims/${id}`)).body.lines[0].id;
    expect((await w.e1.delete(`/api/claims/${id}/lines/${line}`)).status).toBe(200);
    await w.draft(w.e2, [taxi]);
  });
});

describe('承認', () => {
  it('自分の申請は承認できず、従業員は承認できない', async () => {
    const w = await world();
    const mine = await w.submitted(w.ap, [train]);
    expect((await w.ap.post(`/api/claims/${mine}/approve`)).status).toBe(403);
    const other = await w.submitted(w.e1, [train]);
    expect((await w.e2.post(`/api/claims/${other}/approve`)).status).toBe(403);
    expect((await w.ac.post(`/api/claims/${other}/approve`)).status).toBe(403); // 経理は承認者ではない
    expect((await w.admin.post(`/api/claims/${mine}/approve`)).status).toBe(200);
  });
  it('10 万円を超える申請は管理者だけ(10 万円ちょうどは承認者でも可)', async () => {
    const w = await world();
    const big = await w.submitted(w.e1, [{ category: 'lodging', description: '長期出張', amount: 100001, rate: 10, receiptSha256: receipt(3) }]);
    const r = await w.ap.post(`/api/claims/${big}/approve`);
    expect(r.status).toBe(409); expect(r.body.error.message).toContain('管理者');
    expect((await w.admin.post(`/api/claims/${big}/approve`)).status).toBe(200);
    const edge = await w.submitted(w.e1, [{ category: 'lodging', description: '出張', amount: 100000, rate: 10, receiptSha256: receipt(4) }]);
    expect((await w.ap.post(`/api/claims/${edge}/approve`)).status).toBe(200);
  });
  it('差し戻し → 修正 → 再申請(番号は変わらない)', async () => {
    const w = await world();
    const id = await w.submitted(w.e1, [train]);
    const num = (await w.e1.get(`/api/claims/${id}`)).body.number;
    expect((await w.ap.post(`/api/claims/${id}/reject`, {})).status).toBe(422); // 理由が必要
    expect((await w.ap.post(`/api/claims/${id}/reject`, { reason: '日付が違います' })).body).toMatchObject({ status: 'rejected', decisionNote: '日付が違います' });
    expect((await w.e1.post(`/api/claims/${id}/submit`)).status).toBe(409); // 差し戻しのままでは出せない
    expect((await w.e1.post(`/api/claims/${id}/revise`)).body.status).toBe('draft');
    const again = await w.e1.post(`/api/claims/${id}/submit`);
    expect(again.body).toMatchObject({ number: num, status: 'submitted', decisionNote: null });
  });
  it('取り下げと、承認済みの再承認・支払い前の取り下げ不可', async () => {
    const w = await world();
    const id = await w.submitted(w.e1, [train]);
    expect((await w.e1.post(`/api/claims/${id}/withdraw`)).body.status).toBe('draft');
    await w.e1.post(`/api/claims/${id}/submit`); await w.ap.post(`/api/claims/${id}/approve`);
    expect((await w.ap.post(`/api/claims/${id}/approve`)).status).toBe(409);
    expect((await w.e1.post(`/api/claims/${id}/withdraw`)).status).toBe(409);
    expect((await w.e1.post(`/api/claims/${id}/lines`, { date: '2026-11-05', category: 'other', description: 'x', amount: 500, rate: 10 })).status).toBe(409);
  });
});

describe('インボイスの登録番号', () => {
  it('照会結果の控えが無いと承認できず、登録後に承認できる', async () => {
    const w = await world();
    const id = await w.submitted(w.e1, [taxi]);
    const draft = (await w.e1.get(`/api/claims/${id}`)).body.lines[0];
    expect(draft).toMatchObject({ basis: 'qualified', unverified: true }); // 暫定
    const r = await w.ap.post(`/api/claims/${id}/approve`);
    expect(r.status).toBe(409); expect(r.body.error.details.invoiceNos).toEqual([T]);
    await w.register();
    expect((await w.ap.post(`/api/claims/${id}/approve`)).body.lines[0]).toMatchObject({ basis: 'qualified', deductible: 300 });
  });
  it('登録日より前の取引は適格請求書にならず、経過措置(70%)になる', async () => {
    const w = await world();
    await w.register(T, '2026-11-06'); // 取引は 11/05
    const id = await w.submitted(w.e1, [taxiBig]);
    const l = (await w.ap.post(`/api/claims/${id}/approve`)).body.lines[0];
    expect(l).toMatchObject({ basis: 'transitional', pct: 70, tax: 1000, deductible: 700 }); expect(l.reasons.join()).toContain('登録日');
  });
  it('失効した登録は失効日以後の取引に使えない', async () => {
    const w = await world();
    await w.ac.put('/api/registry', { invoiceNo: T, registeredOn: '2023-10-01', revokedOn: '2026-11-05' });
    const id = await w.submitted(w.e1, [taxiBig]);
    expect((await w.ap.post(`/api/claims/${id}/approve`)).body.lines[0].basis).toBe('transitional');
    const small = await w.submitted(w.e2, [{ ...taxi, receiptSha256: receipt(8) }]); // 3,300 円は少額特例
    expect((await w.ap.post(`/api/claims/${small}/approve`)).body.lines[0].basis).toBe('small_amount');
  });
  it('控えの登録は経理・管理者だけ。失効日は登録日より後', async () => {
    const w = await world();
    expect((await w.e1.put('/api/registry', { invoiceNo: T, registeredOn: '2023-10-01' })).status).toBe(403);
    expect((await w.ac.put('/api/registry', { invoiceNo: T, registeredOn: '2023-10-01', revokedOn: '2023-10-01' })).status).toBe(422);
    expect((await w.ac.put('/api/registry', { invoiceNo: 'T12', registeredOn: '2023-10-01' })).status).toBe(422);
  });
});

describe('仮払の精算', () => {
  it('仮払の申請 → 支給 → 精算(差額だけ支払い)', async () => {
    const w = await world(); await w.register();
    const adv = (await w.e1.post('/api/advances', { amount: 20000, purpose: '出張' })).body.id;
    expect((await w.e1.post('/api/claims', { title: 't', advanceId: adv })).status).toBe(409); // 未支給
    expect((await w.e1.post(`/api/advances/${adv}/issue`)).status).toBe(403);
    expect((await w.ac.post(`/api/advances/${adv}/issue`)).body.status).toBe('issued');
    expect((await w.ac.post(`/api/advances/${adv}/issue`)).status).toBe(409);
    const id = await w.submitted(w.e1, [taxi, train], { advanceId: adv }); // 4500 円
    expect((await w.e2.post('/api/claims', { title: 'x', advanceId: adv })).status).toBe(404); // 他人の仮払
    expect((await w.e1.post('/api/claims', { title: 'x', advanceId: adv })).status).toBe(409); // 精算中
    await w.ap.post(`/api/claims/${id}/approve`);
    expect((await w.e1.get(`/api/claims/${id}`)).body).toMatchObject({ total: 4500, payable: -15500 });
    const pay = await w.ac.post('/api/payments', { claimIds: [id], payDate: '2026-11-25' }, { 'idempotency-key': 'k' });
    expect(pay.body.items[0]).toMatchObject({ advance: 20000, net: -15500, refund: true });
    expect((await w.ac.get('/api/advances')).body.items[0].status).toBe('settled');
    const csv = await (await w.ac.get(`/api/payments/${pay.body.batchId}/csv`)).raw.text();
    expect(csv).toContain('返金'); expect(csv).toContain('15500');
    const rows = parseCsv((await (await w.ac.get('/api/journal.csv?month=2026-11')).raw.text()).replace(/^﻿/, '')).filter((r) => r[0] === '2026-11-25');
    expect(rows.map((r) => [r[2], r[3], r[4]])).toEqual([['借方', '未払金', '4500'], ['貸方', '仮払金', '20000'], ['借方', '普通預金', '15500']]);
  });
});

describe('支払いの二重実行', () => {
  it('同じ Idempotency-Key の再送は同じ結果を返し、二重に払わない', async () => {
    const w = await world();
    const id = await w.submitted(w.e1, [train]); await w.ap.post(`/api/claims/${id}/approve`);
    const body = { claimIds: [id], payDate: '2026-11-25' };
    const a = await w.ac.post('/api/payments', body, { 'idempotency-key': 'abc' });
    const b = await w.ac.post('/api/payments', body, { 'idempotency-key': 'abc' });
    expect(a.status).toBe(201); expect(b.status).toBe(200); expect(b.headers.get('idempotent-replayed')).toBe('true'); expect(b.body).toEqual(a.body);
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM payment_batches').get()).toEqual({ n: 1 });
    expect((await w.ac.post('/api/payments', { ...body, payDate: '2026-11-26' }, { 'idempotency-key': 'abc' })).status).toBe(422); // 別の内容で使い回し
    expect((await w.ac.post('/api/payments', body, { 'idempotency-key': 'new' })).status).toBe(409); // もう支払い済み
    expect((await w.ac.post('/api/payments', body)).status).toBe(422); // キーが無い
  });
  it('承認前の申請が混ざると全体が失敗し、何も払われない', async () => {
    const w = await world();
    const ok = await w.submitted(w.e1, [train]); await w.ap.post(`/api/claims/${ok}/approve`);
    const pending = await w.submitted(w.e2, [train]);
    const r = await w.ac.post('/api/payments', { claimIds: [ok, pending], payDate: '2026-11-25' }, { 'idempotency-key': 'k' });
    expect(r.status).toBe(409);
    expect((await w.e1.get(`/api/claims/${ok}`)).body.status).toBe('approved');
    expect((await w.e1.post('/api/payments', { claimIds: [ok], payDate: '2026-11-25' }, { 'idempotency-key': 'k2' })).status).toBe(403);
  });
});

describe('見える範囲と検索', () => {
  it('下書きは本人だけ、提出済みは承認者・経理・管理者が見られる', async () => {
    const w = await world();
    const d = await w.draft(w.e1, [train]);
    for (const c of [w.e2, w.ap, w.ac, w.admin]) expect((await c.get(`/api/claims/${d}`)).status).toBe(404);
    await w.e1.post(`/api/claims/${d}/submit`);
    expect((await w.e2.get(`/api/claims/${d}`)).status).toBe(404);
    for (const c of [w.ap, w.ac, w.admin]) expect((await c.get(`/api/claims/${d}`)).status).toBe(200);
    expect((await w.e2.get('/api/claims')).body.items).toHaveLength(0);
    expect((await w.ap.get('/api/claims')).body.items).toHaveLength(1);
  });
  it('電子帳簿保存法の検索: 日付・金額の範囲と取引先で絞る(従業員は自分の分だけ)', async () => {
    const w = await world();
    await w.submitted(w.e1, [{ ...taxi }, { category: 'supplies', description: '文具', vendor: 'B商店', amount: 800, rate: 10, date: '2026-10-20' }]);
    await w.submitted(w.e2, [{ category: 'supplies', description: '文具', vendor: 'B商店', amount: 5000, rate: 10, receiptSha256: receipt(7) }]);
    const s = async (c: typeof w.ac, qs: string) => (await c.get(`/api/search?${qs}`)).body.items.map((x: any) => x.amount);
    expect(await s(w.ac, 'from=2026-11-01&to=2026-11-30')).toEqual([3300, 5000]);
    expect(await s(w.ac, 'min=1000&max=4000')).toEqual([3300]);
    expect(await s(w.ac, 'vendor=b商店')).toEqual([800, 5000]);
    expect(await s(w.e1, 'vendor=b商店')).toEqual([800]);
    expect((await w.ac.get('/api/search?from=2026-13-01')).status).toBe(422);
    expect((await w.ac.get('/api/search?min=-1')).status).toBe(422);
  });
  it('監査ログに状態の変更と操作者が残る。記録は書き換えられない', async () => {
    const w = await world();
    const id = await w.submitted(w.e1, [train]); await w.ap.post(`/api/claims/${id}/approve`);
    const rows = w.db.prepare("SELECT new_values, actor FROM audit_log WHERE table_name = 'claims' AND action = 'update' ORDER BY id").all() as { new_values: string; actor: string }[];
    expect(rows.map((r) => JSON.parse(r.new_values).status)).toEqual(['submitted', 'approved']);
    expect(rows[1]!.actor).toBe(`user:${w.uid('ap@x.example.com')}`);
    expect(() => w.db.exec('UPDATE audit_log SET actor = NULL')).toThrow(/append-only/);
  });
  it('状態遷移の定義に誤りがない', async () => {
    const { claimMachine, advanceMachine } = await import('../src/service');
    expect(claimMachine.validate()).toEqual([]); expect(advanceMachine.validate()).toEqual([]);
  });
});
