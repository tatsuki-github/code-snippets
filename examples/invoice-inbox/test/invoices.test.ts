import { describe, expect, it } from 'vitest';
import { goodFields, pdf, world, type World } from './helpers';
import { expectApiError } from '../src/lib/apiTestKit';

const get = async (w: World, id: string) => (await w.c.clerk.get(`/api/invoices/${id}`)).body.invoice;
const events = (w: World, id: string) => (w.db.prepare('SELECT type FROM events WHERE stream_id = ? ORDER BY version').all(`invoice-${id}`) as { type: string }[]).map((e) => e.type);

describe('取り込み', () => {
  it('PDF を取り込む。ファイルの種類は中身で判定し、ファイル名は無害化する', async () => {
    const w = await world();
    const r = await w.upload(w.c.clerk, pdf(), '../../etc/請求書\n.pdf');
    expect(r.status).toBe(201);
    expect(r.body.replayed).toBe(false);
    const inv = await get(w, r.body.id);
    expect(inv).toMatchObject({ status: 'received', fileName: '.._.._etc_請求書_.pdf' });
    const file = await w.c.clerk.request('GET', `/api/invoices/${r.body.id}/file`);
    expect(file.headers.get('content-type')).toBe('application/pdf');
    expect(file.headers.get('cache-control')).toBe('private, no-store');
  });
  it('画像と名乗る HTML/SVG・空・巨大なファイルは拒否。同じファイルの二重取り込みは 409', async () => {
    const w = await world();
    const bad = (bytes: Uint8Array, type = 'application/pdf') => w.c.clerk.request('POST', '/api/invoices', bytes, { 'content-type': type, 'x-file-name': 'a.pdf' });
    expectApiError(await bad(new TextEncoder().encode('<svg onload=alert(1)></svg>'), 'image/png'), 422);
    expectApiError(await bad(new TextEncoder().encode('<html><script>')), 422);
    expectApiError(await bad(new Uint8Array(0)), 422);
    const huge = new Uint8Array(11 * 1024 * 1024);
    huge.set([0x25, 0x50, 0x44, 0x46, 0x2d]); // 先頭は PDF
    expectApiError(await bad(huge), 413);
    const same = pdf('same');
    const first = await w.upload(w.c.clerk, same);
    const dup = await w.upload(w.c.clerk2, same);
    expectApiError(dup, 409, 'duplicate_file');
    expect(dup.body.error.details.fileId).toBeTruthy();
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM files').get() as { n: number }).n).toBe(1);
    expect(first.status).toBe(201);
  });
  it('Idempotency-Key: 通信の再送で 2 件作らない(同じ ID を返す)。別の利用者の同じキーは別の請求書', async () => {
    const w = await world();
    const bytes = pdf('idem');
    const a = await w.upload(w.c.clerk, bytes, 'a.pdf', 'req-1');
    const b = await w.upload(w.c.clerk, bytes, 'a.pdf', 'req-1');
    expect(b.body).toMatchObject({ id: a.body.id, replayed: true });
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM events WHERE type = 'InvoiceReceived'").get() as { n: number }).n).toBe(1);
    const other = await w.upload(w.c.clerk2, pdf('idem2'), 'a.pdf', 'req-1');
    expect(other.body.id).not.toBe(a.body.id);
  });
  it('権限: 取り込みは clerk と admin だけ。未認証は 401。ID の形式が不正なら 404', async () => {
    const w = await world();
    expectApiError(await w.upload(w.c.ap1), 403);
    expectApiError(await w.upload(w.c.acct), 403);
    expect((await w.upload(w.c.admin)).status).toBe(201);
    expectApiError(await w.client().get('/api/invoices'), 401);
    expectApiError(await w.c.clerk.get('/api/invoices/not-a-uuid'), 404);
    expectApiError(await w.c.clerk.get(`/api/invoices/${crypto.randomUUID()}`), 404);
  });
  it('取り込みの回数を制限する(AI 読み取りは費用がかかる)', async () => {
    const w = await world({ rate: { upload: 3 } });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await w.upload(w.c.clerk, pdf(`r${i}`))).status);
    expect(codes).toEqual([201, 201, 201, 429, 429]);
  });
});

describe('AI による読み取り', () => {
  it('項目を取り出して状態を extracted にし、警告を付ける。イベントとして記録される', async () => {
    const w = await world();
    const id = await w.receive();
    const r = await w.c.clerk.post(`/api/invoices/${id}/extract`);
    expect(r.body.invoice).toMatchObject({ status: 'extracted', fields: { vendorName: '株式会社ヤマダ商事', total: 110_000 }, warnings: [] });
    expect(events(w, id)).toEqual(['InvoiceReceived', 'ExtractionCompleted']);
    expectApiError(await w.c.clerk.post(`/api/invoices/${id}/extract`), 409); // 読み取り済みを黙って上書きしない
    expect(w.ai.calls).toBe(1);
  });
  it('人が確認すべき点を警告にする: 登録番号の欠落/形式・合計の不一致・期日の矛盾', async () => {
    const w = await world();
    const warn = async (f: object) => { w.ai.next = goodFields(f); const id = await w.receive(undefined, pdf()); return (await w.c.clerk.post(`/api/invoices/${id}/extract`)).body.invoice.warnings as string[]; };
    expect(await warn({ registrationNo: null })).toEqual(['registration_no_missing']);
    expect(await warn({ registrationNo: 'T123' })).toEqual(['registration_no_format']);
    expect(await warn({ total: 109_999 })).toEqual(['total_mismatch']);
    expect(await warn({ dueDate: '2026-10-01' })).toEqual(['due_before_issue']);
    expect(await warn({ lines: [{ description: 'x', amount: 1000, taxRate: 9 as never }] })).toEqual(['invalid_lines']); // AI の読み間違い(税率 9)でも落ちない
    expect(await warn({ lines: [{ description: 'a', amount: 1005, taxRate: 8 }, { description: 'b', amount: 2000, taxRate: 10 }], total: 3_285 })).toEqual([]); // 税率別の合算(1,005×8% = 80 + 2,000×10% = 200)
  });
  it('読み取りに失敗しても記録し、再試行できる。他の操作と重なったら結果で上書きしない', async () => {
    const w = await world();
    const id = await w.receive();
    w.ai.next = new Error('LLM timeout');
    expectApiError(await w.c.clerk.post(`/api/invoices/${id}/extract`), 502, 'extraction_failed');
    expect((await get(w, id)).status).toBe('extraction_failed');
    w.ai.next = goodFields();
    expect((await w.c.clerk.post(`/api/invoices/${id}/extract`)).body.invoice.status).toBe('extracted');
    // 読み取り中に別の人が手入力で訂正した場合: 読み取り結果は古い版に基づくので、追記せず 409
    const id2 = await w.receive(undefined, pdf());
    w.ai.during = () => w.svc.correct({ userId: w.userId('clerk2@x.example.com'), role: 'clerk' }, id2, 1, { vendorName: '手入力の会社' });
    expectApiError(await w.c.clerk.post(`/api/invoices/${id2}/extract`), 409);
    w.ai.during = undefined;
    expect((await get(w, id2)).fields.vendorName).toBe('手入力の会社');
  });
});

describe('訂正と申請', () => {
  it('訂正は版を確認する(古い版は 409)。訂正後は警告を再計算し、変更した項目が記録される', async () => {
    const w = await world();
    const id = await w.extracted({ total: 109_999 });
    const v = (await get(w, id)).version as number;
    expect((await get(w, id)).warnings).toEqual(['total_mismatch']);
    const r = await w.c.clerk.patch(`/api/invoices/${id}/fields`, { version: v, total: 110_000 });
    expect(r.body.invoice).toMatchObject({ warnings: [], fields: { total: 110_000 }, version: v + 1 });
    expectApiError(await w.c.clerk2.patch(`/api/invoices/${id}/fields`, { version: v, total: 1 }), 409);
    const ev = w.db.prepare("SELECT data FROM events WHERE type = 'FieldsCorrected'").get() as { data: string };
    expect(JSON.parse(ev.data).changed).toEqual(['total']);
    expectApiError(await w.c.ap1.patch(`/api/invoices/${id}/fields`, { version: v + 1, total: 1 }), 403);
    expectApiError(await w.c.clerk.patch(`/api/invoices/${id}/fields`, { version: v + 1, issueDate: '2026/11/01' }), 422);
    expectApiError(await w.c.clerk.patch(`/api/invoices/${id}/fields`, { version: v + 1, lines: [{ description: 'x', amount: 1, taxRate: 9 }] }), 422);
  });
  it('申請: 必須項目が揃っていること。承認の必要人数は 100 万円未満 1 人、以上 2 人', async () => {
    const w = await world();
    const lacking = await w.extracted({ invoiceNo: null, total: null });
    const r = await w.c.clerk.post(`/api/invoices/${lacking}/submit`);
    expectApiError(r, 422);
    expect(r.body.error.details.missing).toEqual(['invoiceNo', 'total']);
    const small = await w.submitted({ invoiceNo: 'S-1', lines: [{ description: 'a', amount: 909_090, taxRate: 10 }], total: 999_999 });
    expect(await get(w, small)).toMatchObject({ status: 'pending_approval', requiredApprovals: 1 });
    const big = await w.submitted({ invoiceNo: 'B-1', lines: [{ description: 'a', amount: 909_091, taxRate: 10 }], total: 1_000_000 });
    expect(await get(w, big)).toMatchObject({ requiredApprovals: 2 });
    expectApiError(await w.c.clerk.post(`/api/invoices/${small}/submit`), 409); // 申請済みは再申請できない
  });
  it('同じ取引先・同じ請求書番号は 1 件だけ(会社名の表記ゆれ・全角半角を吸収)。取り消すと番号は再び使える', async () => {
    const w = await world();
    const first = await w.submitted({ vendorName: '株式会社ヤマダ商事', invoiceNo: 'DUP-1' });
    const second = await w.extracted({ vendorName: '(株)ヤマダ商事', invoiceNo: 'DUP-1' });
    const r = await w.c.clerk.post(`/api/invoices/${second}/submit`);
    expectApiError(r, 409, 'duplicate_invoice');
    expect(r.body.error.details.invoiceId).toBe(first);
    expect((await get(w, second)).status).toBe('extracted');
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM invoice_numbers').get() as { n: number }).n).toBe(1);
    const other = await w.extracted({ vendorName: '株式会社別の会社', invoiceNo: 'DUP-1' });
    expect((await w.c.clerk.post(`/api/invoices/${other}/submit`)).status).toBe(200); // 取引先が違えば同じ番号でもよい
    expect((await w.c.admin.post(`/api/invoices/${first}/void`, { reason: '取引先が再発行' })).status).toBe(200);
    expect((await w.c.clerk.post(`/api/invoices/${second}/submit`)).status).toBe(200);
  });
});

describe('承認', () => {
  it('承認者だけが承認できる。申請者本人は承認も差し戻しもできない(職務分掌)', async () => {
    const w = await world();
    const id = await w.submitted();
    expectApiError(await w.c.clerk.post(`/api/invoices/${id}/approve`), 403);
    expectApiError(await w.c.acct.post(`/api/invoices/${id}/approve`), 403);
    expectApiError(await w.c.ap1.post(`/api/invoices/${id}/schedule`, { payOn: '2026-12-01' }), 403);
    const adminSubmitted = await w.extracted({ invoiceNo: 'ADM-1' });
    await w.c.admin.post(`/api/invoices/${adminSubmitted}/submit`);
    expectApiError(await w.c.admin.post(`/api/invoices/${adminSubmitted}/approve`), 403); // admin でも自分が申請したものは承認できない
    expectApiError(await w.c.admin.post(`/api/invoices/${adminSubmitted}/reject`, { reason: 'x' }), 403);
    expect((await w.c.ap1.post(`/api/invoices/${id}/approve`)).body.invoice.status).toBe('approved');
  });
  it('2 人承認: 1 人目では承認待ちのまま。同じ人の二重承認は 409。2 人目で承認済み。承認後は何もできない', async () => {
    const w = await world();
    const id = await w.submitted({ invoiceNo: 'BIG', lines: [{ description: 'a', amount: 2_000_000, taxRate: 10 }], total: 2_200_000 });
    expect((await w.c.ap1.post(`/api/invoices/${id}/approve`)).body.invoice).toMatchObject({ status: 'pending_approval', approvals: 1, requiredApprovals: 2 });
    expectApiError(await w.c.ap1.post(`/api/invoices/${id}/approve`), 409);
    expect((await get(w, id)).approvals).toBe(1);
    expect((await w.c.ap2.post(`/api/invoices/${id}/approve`)).body.invoice.status).toBe('approved');
    expectApiError(await w.c.ap2.post(`/api/invoices/${id}/approve`), 409);
    expectApiError(await w.c.ap2.post(`/api/invoices/${id}/reject`, { reason: '遅い' }), 409);
  });
  it('差し戻し: 理由が必要。訂正して再申請すると承認の記録はやり直し', async () => {
    const w = await world();
    const id = await w.submitted({ invoiceNo: 'RJ-1', lines: [{ description: 'a', amount: 2_000_000, taxRate: 10 }], total: 2_200_000 });
    await w.c.ap1.post(`/api/invoices/${id}/approve`);
    expectApiError(await w.c.ap2.post(`/api/invoices/${id}/reject`, { reason: '  ' }), 422);
    expect((await w.c.ap2.post(`/api/invoices/${id}/reject`, { reason: '金額が違う' })).body.invoice).toMatchObject({ status: 'rejected', rejectedReason: '金額が違う', approvals: 0 });
    const v = (await get(w, id)).version as number;
    await w.c.clerk.patch(`/api/invoices/${id}/fields`, { version: v, total: 2_200_000 });
    expect((await get(w, id)).status).toBe('rejected'); // 訂正しただけでは再申請にならない
    expect((await w.c.clerk.post(`/api/invoices/${id}/submit`)).status).toBe(200);
    expect(await get(w, id)).toMatchObject({ status: 'pending_approval', approvals: 0, rejectedReason: null });
    expect((await w.c.ap1.post(`/api/invoices/${id}/approve`)).body.invoice.approvals).toBe(1); // 前回の承認は引き継がない
  });
  it('2 人の承認者がほぼ同時に承認しても、記録が欠けたり重複したりしない', async () => {
    const w = await world();
    const id = await w.submitted({ invoiceNo: 'PAR', lines: [{ description: 'a', amount: 2_000_000, taxRate: 10 }], total: 2_200_000 });
    const rs = await Promise.all([w.c.ap1.post(`/api/invoices/${id}/approve`), w.c.ap2.post(`/api/invoices/${id}/approve`)]);
    expect(rs.map((r) => r.status)).toEqual([200, 200]);
    expect(await get(w, id)).toMatchObject({ status: 'approved', approvals: 2 });
    expect(events(w, id).filter((t) => t === 'Approved')).toHaveLength(2);
  });
});

describe('支払い・取り消し', () => {
  it('承認済みだけ支払予定にでき、過去日・不正な日付は拒否。支払い済みは何度呼んでも 1 回だけ記録', async () => {
    const w = await world();
    const id = await w.submitted();
    expectApiError(await w.c.acct.post(`/api/invoices/${id}/schedule`, { payOn: '2026-12-01' }), 409); // 承認前
    await w.c.ap1.post(`/api/invoices/${id}/approve`);
    for (const payOn of ['2026-11-08', '2026/12/01', 'あした', '2026-02-30']) expectApiError(await w.c.acct.post(`/api/invoices/${id}/schedule`, { payOn }), 422);
    expect((await w.c.acct.post(`/api/invoices/${id}/schedule`, { payOn: '2026-11-09' })).body.invoice).toMatchObject({ status: 'payment_scheduled', payOn: '2026-11-09' }); // 今日(JST)は可
    expectApiError(await w.c.acct.post(`/api/invoices/${id}/schedule`, { payOn: '2026-12-01' }), 409);
    expect((await w.c.acct.post(`/api/invoices/${id}/pay`)).body.invoice).toMatchObject({ status: 'paid', paidOn: '2026-11-09' });
    expect((await w.c.acct.post(`/api/invoices/${id}/pay`)).body.invoice.status).toBe('paid');
    expect(events(w, id).filter((t) => t === 'PaymentCompleted')).toHaveLength(1);
    expectApiError(await w.c.admin.post(`/api/invoices/${id}/void`, { reason: '誤り' }), 409); // 支払い済みは取り消せない
  });
  it('取り消しは admin だけ。理由が必要で、取り消した請求書には何もできない', async () => {
    const w = await world();
    const id = await w.extracted();
    expectApiError(await w.c.clerk.post(`/api/invoices/${id}/void`, { reason: 'x' }), 403);
    expectApiError(await w.c.admin.post(`/api/invoices/${id}/void`, { reason: '' }), 422);
    expect((await w.c.admin.post(`/api/invoices/${id}/void`, { reason: '重複' })).status).toBe(200);
    expect((await get(w, id)).status).toBe('void');
    for (const p of ['submit', 'approve', 'pay']) expectApiError(await w.c.admin.post(`/api/invoices/${id}/${p}`), 409);
    expectApiError(await w.c.admin.post(`/api/invoices/${id}/void`, { reason: 'もう一度' }), 409);
  });
});

describe('監査証跡と参照用の表(プロジェクション)', () => {
  it('イベントが誰がいつ何をしたかの記録になる。閲覧できるのは admin・accounting・approver だけ。イベントは変更も削除もできない', async () => {
    const w = await world();
    const id = await w.approved();
    w.clock.advance(60_000);
    await w.c.acct.post(`/api/invoices/${id}/schedule`, { payOn: '2026-12-01' });
    const h = (await w.c.ap1.get(`/api/invoices/${id}/events`)).body.events;
    expect(h.map((e: { type: string }) => e.type)).toEqual(['InvoiceReceived', 'ExtractionCompleted', 'SubmittedForApproval', 'Approved', 'PaymentScheduled']);
    expect(h.map((e: { version: number }) => e.version)).toEqual([1, 2, 3, 4, 5]);
    expect(h[3].by).toBe(w.userId('ap1@x.example.com'));
    expect(h[4].at > h[3].at).toBe(true);
    expectApiError(await w.c.clerk.get(`/api/invoices/${id}/events`), 403);
    expect(() => w.db.prepare("UPDATE events SET type = 'X'").run()).toThrow(/append-only/);
    expect(() => w.db.prepare('DELETE FROM events').run()).toThrow(/append-only/);
  });
  it('一覧は参照用の表から返し、状態・取引先で絞れる。ページング', async () => {
    const w = await world();
    const a = await w.submitted({ invoiceNo: 'L-1' });
    await w.extracted({ invoiceNo: 'L-2', vendorName: '株式会社別の会社' });
    await w.receive();
    const all = (await w.c.clerk.get('/api/invoices')).body;
    expect(all.total).toBe(3);
    expect((await w.c.clerk.get('/api/invoices?status=pending_approval')).body.invoices.map((i: { id: string }) => i.id)).toEqual([a]);
    expect((await w.c.clerk.get(`/api/invoices?vendor=${encodeURIComponent('(株)ヤマダ商事')}`)).body.total).toBe(1);
    expect((await w.c.clerk.get('/api/invoices?limit=2&offset=2')).body.invoices).toHaveLength(1);
    expectApiError(await w.c.clerk.get('/api/invoices?limit=0'), 422);
    expect((await w.c.clerk.get("/api/invoices?status=x' OR '1'='1")).body.total).toBe(0);
    expect(all.invoices.find((i: { id: string }) => i.id === a)).toMatchObject({ vendorName: '株式会社ヤマダ商事', total: 110_000, approvals: 0, requiredApprovals: 1 });
  });
  it('表を空にして作り直しても、増分で作った結果と同じ(イベントが正本)。壊れた表も復旧できる', async () => {
    const w = await world();
    await w.approved(); await w.submitted({ invoiceNo: 'R-2' }); await w.extracted({ invoiceNo: 'R-3' });
    const dump = () => JSON.stringify(w.db.prepare('SELECT * FROM invoice_list ORDER BY id').all());
    const before = dump();
    w.db.exec("UPDATE invoice_list SET status = 'paid', total = 1");   // 表が壊れた状態を再現
    expectApiError(await w.c.clerk.post('/api/admin/rebuild-projections'), 403);
    const r = await w.c.admin.post('/api/admin/rebuild-projections');
    expect(r.body.processed).toBeGreaterThan(0);
    expect(dump()).toBe(before);
  });
  it('支払予定の月次レポート(取引先別)と CSV。取引先名の先頭が式の文字でも、表計算で実行されない', async () => {
    const w = await world();
    for (const [no, vendor] of [['P-1', '株式会社ヤマダ商事'], ['P-2', '株式会社ヤマダ商事'], ['P-3', '=cmd|calc']] as const) {
      const id = await w.approved({ invoiceNo: no, vendorName: vendor });
      await w.c.acct.post(`/api/invoices/${id}/schedule`, { payOn: '2026-12-15' });
    }
    const json = (await w.c.acct.get('/api/reports/payables?month=2026-12')).body;
    expect(json.payables).toEqual([{ vendorName: '株式会社ヤマダ商事', invoices: 2, total: 220_000 }, { vendorName: '=cmd|calc', invoices: 1, total: 110_000 }]);
    const csv = await w.c.acct.request('GET', '/api/reports/payables?month=2026-12&format=csv');
    const text = await csv.raw.text();
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect([...new Uint8Array(await (await w.c.acct.request('GET', '/api/reports/payables?month=2026-12&format=csv')).raw.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM(Excel で文字化けしない)
    expect(text).toContain("'=cmd|calc");   // 先頭に ' を付けて式として扱わせない
    expectApiError(await w.c.clerk.get('/api/reports/payables?month=2026-12'), 403);
    expectApiError(await w.c.acct.get('/api/reports/payables?month=2026-13'), 422);
  });
});
