import { describe, expect, it } from 'vitest';
import { parseInvoice, validateInvoice } from '../src/lib/jpPintInvoice';
import { enc, input, OUR, theirs, THEIR, world, xmlOf } from './helpers';

describe('発行から配達まで', () => {
  it('発行 → 送信 → 配達。XML は規則に合い、記録は改ざん検知つき', async () => {
    const w = await world(); await w.setup();
    const r = await w.issue();
    expect(r.status).toBe(201); expect(r.body).toMatchObject({ number: 'INV-2026-00001', total: 98800, taxTotal: 8800 }); // 80000×10% + 10000×8%
    const xml = await (await w.sales.get(`/api/invoices/${r.body.id}/xml`)).raw.text();
    const p = parseInvoice(xml);
    expect(validateInvoice(p)).toEqual([]);
    expect(p.seller).toMatchObject({ taxId: OUR, name: '株式会社自社', city: '千代田区' }); // 売り手は自社の情報から作られる
    const sent = await w.ap.post(`/api/invoices/${r.body.id}/send`, { messageId: 'm1' });
    expect(sent.body).toMatchObject({ status: 'sent', attempts: 1, messageId: 'm1' });
    expect((await w.ap.post(`/api/invoices/${r.body.id}/result`, { messageId: 'm1', ok: true })).body.status).toBe('delivered');
    expect((await w.ac.get('/api/ledger/verify')).body).toMatchObject({ ok: true, count: 3 }); // 発行・送信・配達
    expect((await w.sales.get(`/api/invoices/${r.body.id}`)).body.sha256).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
  it('自社の情報が無いと発行できない。設定は管理者だけで、電子アドレスの値を検査する', async () => {
    const w = await world();
    expect((await w.issue()).status).toBe(409);
    const base = { name: '自社', taxId: OUR, endpoint: { scheme: '0221', id: OUR } };
    expect((await w.sales.put('/api/company', base)).status).toBe(403);
    expect((await w.admin.put('/api/company', { ...base, endpoint: { scheme: '0221', id: 'T9999999999999' } })).status).toBe(422); // 登録番号と違う
    expect((await w.admin.put('/api/company', { ...base, endpoint: { scheme: '0188', id: '123' } })).status).toBe(422);
    expect((await w.admin.put('/api/company', { ...base, taxId: 'T123' })).status).toBe(422);
    expect((await w.admin.put('/api/company', { ...base, endpoint: { scheme: '0188', id: '1000000000001' } })).status).toBe(200);
  });
  it('同じ Idempotency-Key の再送は同じ請求書を返し、番号を無駄にしない', async () => {
    const w = await world(); await w.setup();
    const a = await w.issue({}, 'same'); const b = await w.issue({}, 'same');
    expect(b.status).toBe(200); expect(b.headers.get('idempotent-replayed')).toBe('true'); expect(b.body).toEqual(a.body);
    expect((await w.sales.post('/api/invoices', input({ note: '別の内容' }), { 'idempotency-key': 'same' })).status).toBe(422);
    expect((await w.issue({}, 'other')).body.number).toBe('INV-2026-00002');
    expect((await w.sales.post('/api/invoices', input())).status).toBe(422); // キーが無い
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM outbound').get()).toEqual({ n: 2 });
  });
  it('規則に合わない請求書は発行せず、採番も戻る', async () => {
    const w = await world(); await w.setup();
    const bad = await w.issue({ period: { start: '2026-11-01', end: '2026-10-01' } });
    expect(bad.status).toBe(422); expect(bad.body.error.details.issues.map((x: any) => x.rule)).toContain('IBR-029');
    const ratio = await w.issue({ lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 1000, category: 'E', rate: 10 }] });
    expect(ratio.status).toBe(422); expect(ratio.body.error.message).toContain('rate must be 0');
    expect((await w.issue({ issueDate: '2026-11-10' })).status).toBe(422); // 未来
    expect((await w.issue({ issueDate: '2026-02-30' })).status).toBe(422);
    expect((await w.issue()).body.number).toBe('INV-2026-00001'); // 失敗では番号が進まない
  });
  it('発行の権限と、プレビュー(保存しない)', async () => {
    const w = await world(); await w.setup();
    expect((await w.ap.post('/api/invoices', input(), { 'idempotency-key': 'x' })).status).toBe(403);
    expect((await w.ac.post('/api/invoices', input(), { 'idempotency-key': 'x' })).status).toBe(403);
    const pv = await w.ac.post('/api/invoices/preview', input());
    expect(pv.body.totals).toMatchObject({ taxTotal: 8800, payable: 98800 }); expect(pv.body.issues).toEqual([]);
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM outbound').get()).toEqual({ n: 0 });
  });
  it('発行した請求書は書き換え・削除できない', async () => {
    const w = await world(); await w.setup(); await w.issue();
    expect(() => w.db.exec("UPDATE outbound SET xml = '<x/>'")).toThrow(/immutable/);
    expect(() => w.db.exec('UPDATE outbound SET total = 1')).toThrow(/immutable/);
    expect(() => w.db.exec('DELETE FROM outbound')).toThrow(/cannot be deleted/);
    w.db.exec("UPDATE outbound SET failure = 'x'"); // 送信の状態は更新できる
  });
});

describe('送信の状態', () => {
  it('失敗 → 再送 → 配達。通知の再送は 1 回だけ反映、別の messageId は拒否', async () => {
    const w = await world(); await w.setup(); const id = (await w.issue()).body.id;
    expect((await w.sales.post(`/api/invoices/${id}/send`, { messageId: 'm' })).status).toBe(403);
    expect((await w.ap.post(`/api/invoices/${id}/result`, { messageId: 'm', ok: true })).status).toBe(409); // まだ送っていない
    await w.ap.post(`/api/invoices/${id}/send`, { messageId: 'm1' });
    expect((await w.ap.post(`/api/invoices/${id}/send`, { messageId: 'x' })).status).toBe(409); // 二重の送信依頼
    expect((await w.ap.post(`/api/invoices/${id}/result`, { messageId: 'other', ok: true })).status).toBe(409);
    expect((await w.ap.post(`/api/invoices/${id}/result`, { messageId: 'm1', ok: false, reason: '宛先が見つからない' })).body).toMatchObject({ status: 'failed', failure: '宛先が見つからない' });
    expect((await w.ap.post(`/api/invoices/${id}/send`, { messageId: 'm2' })).body).toMatchObject({ status: 'sent', attempts: 2, failure: null });
    expect((await w.ap.post(`/api/invoices/${id}/result`, { messageId: 'm2', ok: true })).body.status).toBe('delivered');
    expect((await w.ap.post(`/api/invoices/${id}/result`, { messageId: 'm2', ok: true })).body.status).toBe('delivered'); // 同じ通知の再送
    expect((await w.ap.post(`/api/invoices/${id}/send`, { messageId: 'm3' })).status).toBe(409); // 配達済み
  });
});

describe('受信', () => {
  it('受け取って規則を検査。登録番号の控えが無いと受理できず、登録後に受理できる', async () => {
    const w = await world();
    const r = await w.receive(xmlOf(theirs()));
    expect(r.status).toBe(201); expect(r.body).toMatchObject({ status: 'received', registryCheck: 'unknown', issues: [] });
    const id = r.body.id;
    expect((await w.ac.post(`/api/received/${id}/accept`)).status).toBe(409);
    expect((await w.ac.put('/api/registry', { invoiceNo: THEIR, registeredOn: '2023-10-01' })).status).toBe(200);
    expect((await w.ac.post(`/api/received/${id}/accept`, { note: '確認済み' })).body).toMatchObject({ status: 'accepted', note: '確認済み', registryCheck: 'registered' }); // 受理の時点で確認し直す
  });
  it('登録番号の確認の結果: 登録前・失効後・登録済み', async () => {
    const w = await world();
    const reg = (d: object) => w.ac.put('/api/registry', { invoiceNo: THEIR, ...d });
    await reg({ registeredOn: '2026-10-15' });
    expect((await w.receive(xmlOf(theirs({ number: '1' })))).body.registryCheck).toBe('before_registration'); // 期間の開始 10/01 は登録日より前
    await reg({ registeredOn: '2023-10-01', revokedOn: '2026-10-01' });
    expect((await w.receive(xmlOf(theirs({ number: '2' })))).body.registryCheck).toBe('revoked');
    await reg({ registeredOn: '2023-10-01' });
    expect((await w.receive(xmlOf(theirs({ number: '3' })))).body.registryCheck).toBe('registered');
    const id = (await w.receive(xmlOf(theirs({ number: '3' })))).body.id;
    expect((await w.ac.post(`/api/received/${id}/accept`)).body.status).toBe('accepted');
    await reg({ registeredOn: '2026-10-15' }); // 登録日が取引期間の開始より後だった場合(受理の時点で確認し直す)
    const bad = (await w.receive(xmlOf(theirs({ number: '1' })))).body.id;
    expect((await w.ac.post(`/api/received/${bad}/accept`)).status).toBe(409); // 登録前の請求書は受理できない
    expect((await w.ac.post(`/api/received/${bad}/reject`, {})).status).toBe(422); // 理由が必要
    expect((await w.ac.post(`/api/received/${bad}/reject`, { note: '登録前の取引' })).body.status).toBe('rejected');
  });
  it('規則に合わない請求書は invalid として受け付け、受理できず差し戻す', async () => {
    const w = await world(); await w.ac.put('/api/registry', { invoiceNo: THEIR, registeredOn: '2023-10-01' });
    const xml = xmlOf(theirs()).replace('<cbc:TaxAmount currencyID="JPY">1000</cbc:TaxAmount><cac:TaxCategory>', '<cbc:TaxAmount currencyID="JPY">900</cbc:TaxAmount><cac:TaxCategory>');
    const r = await w.receive(xml);
    expect(r.status).toBe(201); expect(r.body.status).toBe('invalid'); expect(r.body.issues.map((x: any) => x.rule)).toContain('ALIGNED-IBRP-051-JP');
    expect((await w.ac.post(`/api/received/${r.body.id}/accept`)).status).toBe(409);
    expect((await w.ac.post(`/api/received/${r.body.id}/reject`, { note: '税額が不正' })).body.status).toBe('rejected');
  });
  it('同じ原本の再送は同じ結果、同じ番号で内容が違うものは 409', async () => {
    const w = await world(); const x = xmlOf(theirs());
    const a = await w.receive(x); const b = await w.receive(x);
    expect(b.status).toBe(200); expect(b.body).toMatchObject({ id: a.body.id, replayed: true });
    const diff = await w.receive(xmlOf(theirs({ lines: [{ id: '1', name: '部材', quantity: 20, unit: 'C62', unitPrice: 1000, category: 'S', rate: 10 }] })));
    expect(diff.status).toBe(409);
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM inbound').get()).toEqual({ n: 1 });
  });
  it('壊れた XML・DOCTYPE・UBL でない文書・UTF-8 でないバイト列は 422 で、何も保存しない', async () => {
    const w = await world();
    for (const bad of ['<Invoice', '<!DOCTYPE a [<!ENTITY e SYSTEM "file:///etc/passwd">]><a>&e;</a>', '<a xmlns="urn:x"/>', xmlOf(theirs()).replace('<cbc:ID>A-001', '<cbc:ID>A&e;')]) expect((await w.receive(bad)).status).toBe(422);
    expect((await w.ap.post('/api/received', new Uint8Array([0xff, 0xfe, 0x3c]))).status).toBe(422);
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM inbound').get()).toEqual({ n: 0 });
  });
  it('売り手の登録番号が無い請求書は受け付けない。受信は ap・管理者だけ', async () => {
    const w = await world();
    const noTax = xmlOf(theirs()).replace(/<cac:PartyTaxScheme>.*?<\/cac:PartyTaxScheme>/, '');
    const r = await w.receive(noTax); expect(r.status).toBe(422); expect(r.body.error.details.issues.map((x: any) => x.rule)).toContain('ALIGNED-IBR-JP-04');
    expect((await w.sales.post('/api/received', enc(xmlOf(theirs())))).status).toBe(403);
    expect((await w.ac.post('/api/received', enc(xmlOf(theirs())))).status).toBe(403);
  });
  it('原本は変更・削除できない。受理・差し戻しの記録が監査ログと改ざん検知の記録に残る', async () => {
    const w = await world(); await w.ac.put('/api/registry', { invoiceNo: THEIR, registeredOn: '2023-10-01' });
    const id = (await w.receive(xmlOf(theirs()))).body.id; await w.ac.post(`/api/received/${id}/accept`);
    expect(() => w.db.exec("UPDATE inbound SET xml = '<x/>'")).toThrow(/immutable/); expect(() => w.db.exec('DELETE FROM inbound')).toThrow(/cannot be deleted/);
    const a = w.db.prepare("SELECT new_values FROM audit_log WHERE table_name = 'inbound'").all() as { new_values: string }[];
    expect(a.map((x) => JSON.parse(x.new_values).status)).toEqual(['accepted']);
    expect((await w.ac.get('/api/ledger/verify')).body).toMatchObject({ ok: true, count: 2 }); // 受信・受理
    w.db.exec('DROP TRIGGER event_log_no_update'); w.db.exec("UPDATE event_log SET payload = '{}' WHERE seq = 1");
    expect((await w.ac.get('/api/ledger/verify')).body).toMatchObject({ ok: false, reason: 'hash_mismatch', brokenAt: 1 });
  });
  it('電子帳簿保存法の検索: 日付・金額・取引先・状態。営業は見られない', async () => {
    const w = await world();
    await w.receive(xmlOf(theirs({ number: '1', issueDate: '2026-10-05' })));
    await w.receive(xmlOf(theirs({ number: '2', issueDate: '2026-11-05', lines: [{ id: '1', name: 'x', quantity: 5, unit: 'C62', unitPrice: 1000, category: 'S', rate: 10 }] })));
    await w.receive(xmlOf(theirs({ number: '3', issueDate: '2026-11-06', seller: { ...theirs().seller, name: '別の会社', taxId: 'T2000000000002', endpoint: undefined } })));
    const s = async (qs: string) => (await w.ac.get(`/api/received?${qs}`)).body.items.map((x: any) => x.number);
    expect(await s('from=2026-11-01&to=2026-11-30')).toEqual(['2', '3']);
    expect(await s('min=6000')).toEqual(['1', '3']); // 11000 円(税込) / 5500 円
    expect(await s('seller=取引先')).toEqual(['1', '2']); expect(await s(`seller=${THEIR}`)).toEqual(['1', '2']);
    expect(await s('status=received')).toEqual(['1', '2', '3']);
    expect((await w.ac.get('/api/received?from=2026-13-01')).status).toBe(422);
    expect((await w.sales.get('/api/received')).status).toBe(403);
    expect((await w.ac.get('/api/received/999')).status).toBe(404);
  });
  it('状態遷移の定義に誤りがない', async () => {
    const { outboundMachine, inboundMachine } = await import('../src/service');
    expect(outboundMachine.validate()).toEqual([]); expect(inboundMachine.validate()).toEqual(['初期状態から到達できない状態です: invalid']); // invalid は受信時に直接入る状態(初期状態からの遷移ではない)
  });
});
