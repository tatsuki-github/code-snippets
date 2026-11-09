import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('月の請求', () => {
  it('単位数 × 単価(10.84)で総費用、1 割と世帯区分の上限の小さいほうが利用者負担、残りが給付費', async () => {
    const w = await world(); await w.setup();
    const a = await w.client('山田', 'general1'); const b = await w.client('佐藤', 'welfare', '2222222222'); const c = await w.client('鈴木', 'general2', '3333333333');
    await w.serve(a, range(15)); // 18,000 単位 → 195,120 円。1 割 19,512 円 → 上限 9,300 円
    await w.serve(b, range(3));  // 3,600 単位 → 39,024 円。上限 0 円
    await w.serve(c, range(3));  // 39,024 円。1 割 3,902 円 < 上限 37,200 円
    const r = (await w.staff.get('/api/claims/2026-10')).body;
    expect(r.clients.find((x: any) => x.name === '山田')).toMatchObject({ days: 15, units: 18000, cost: 195_120, cap: 9300, copay: 9300, benefit: 185_820 });
    expect(r.clients.find((x: any) => x.name === '佐藤')).toMatchObject({ cost: 39_024, copay: 0, benefit: 39_024 });
    expect(r.clients.find((x: any) => x.name === '鈴木')).toMatchObject({ copay: 3902, benefit: 35_122 });
    expect(r.totals).toEqual({ cost: 195_120 + 39_024 * 2, copay: 9300 + 0 + 3902, benefit: 185_820 + 39_024 + 35_122 });
    expect(JSON.stringify(r)).not.toContain('1234567890'); // 受給者証番号は請求の JSON に出さない
    expect((await w.staff.get('/api/claims/2026-13')).status).toBe(422);
  });
  it('他の事業所の負担の報告があれば上限額管理: この事業所を先頭に上限の残りまで', async () => {
    const w = await world(); await w.setup();
    const a = await w.client('山田', 'general1');
    await w.serve(a, range(3)); // 自事業所の負担 3,902 円
    await w.staff.put(`/api/clients/${a}/other-copays`, { ym: '2026-10', office: 'B事業所', copay: 4000 });
    let x = (await w.staff.get('/api/claims/2026-10')).body.clients[0];
    expect(x.copay).toBe(3902); // 合計 7,902 円 ≤ 9,300 円: そのまま
    await w.staff.put(`/api/clients/${a}/other-copays`, { ym: '2026-10', office: 'B事業所', copay: 6000 }); // 同じ事業所の再報告は上書き
    x = (await w.staff.get('/api/claims/2026-10')).body.clients[0];
    expect(x.copay).toBe(3902);
    expect(x.capManagement).toEqual([{ office: 'この事業所', before: 3902, after: 3902, reduced: 0 }, { office: 'B事業所', before: 6000, after: 5398, reduced: 602 }]);
    expect(x.benefit).toBe(39_024 - 3902);
  });
});

describe('実績の記録', () => {
  it('同じ日は上書き(月の日数は増えない)。支給量を超える日・未来の日付・未知のコードは受け付けない', async () => {
    const w = await world(); await w.setup();
    const a = await w.client('山田', 'general1', '1234567890', 2);
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-10-01', code: 'LV' })).body).toMatchObject({ replaced: false, daysInMonth: 1 });
    await w.admin.post('/api/service-codes', { code: 'HALF', name: '半日', units: 600 });
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-10-01', code: 'HALF' })).body).toMatchObject({ replaced: true, daysInMonth: 1 });
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-10-02', code: 'LV' })).status).toBe(200);
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-10-03', code: 'LV' })).status).toBe(422); // 支給量 2 日
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-10-02', code: 'HALF' })).status).toBe(200); // 既存の日の変更は支給量に関係なく可
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-11-10', code: 'LV' })).status).toBe(422); // 未来
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-10-04', code: 'NOPE' })).status).toBe(422);
    expect((await w.staff.put('/api/clients/999/records', { date: '2026-10-04', code: 'LV' })).status).toBe(404);
    expect((await w.admin.post('/api/service-codes', { code: 'LV', name: 'x', units: 1 })).status).toBe(409);
    const log = w.db.prepare("SELECT old_values, new_values FROM audit_log WHERE table_name = 'records'").all() as any[];
    expect(log.map((l) => JSON.parse(l.old_values).code + '→' + JSON.parse(l.new_values).code)).toEqual(['LV→HALF', 'LV→HALF']);
  });
  it('単価の変更は管理者だけで、小数 2 桁まで', async () => {
    const w = await world();
    expect((await w.staff.put('/api/settings/unit-price', { unitPrice: 10.84 })).status).toBe(403);
    expect((await w.admin.put('/api/settings/unit-price', { unitPrice: 10.845 })).status).toBe(422);
    expect((await w.admin.put('/api/settings/unit-price', { unitPrice: 0.5 })).status).toBe(422);
    expect((await w.admin.put('/api/settings/unit-price', { unitPrice: 11.05 })).status).toBe(200);
  });
});

describe('締めと権限', () => {
  it('締めた月は実績・他事業所の報告を変更できず、請求は締めた時点の内容(単価を変えても同じ)。当月以降・実績なし・二重の締めは拒否', async () => {
    const w = await world(); await w.setup();
    const a = await w.client(); await w.serve(a, range(3));
    expect((await w.staff.post('/api/claims/2026-10/close', {})).status).toBe(403);
    expect((await w.admin.post('/api/claims/2026-11/close', {})).status).toBe(422); // 当月
    expect((await w.admin.post('/api/claims/2026-09/close', {})).status).toBe(422); // 実績なし
    expect((await w.admin.post('/api/claims/2026-10/close', {})).status).toBe(201);
    expect((await w.admin.post('/api/claims/2026-10/close', {})).status).toBe(409);
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-10-20', code: 'LV' })).status).toBe(409);
    expect((await w.staff.put(`/api/clients/${a}/other-copays`, { ym: '2026-10', office: 'B', copay: 1 })).status).toBe(409);
    await w.admin.put('/api/settings/unit-price', { unitPrice: 11.5 });
    expect((await w.staff.get('/api/claims/2026-10')).body).toMatchObject({ unitPrice: 10.84, totals: { cost: 39_024 }, closedAt: expect.any(String) });
    expect((await w.staff.put(`/api/clients/${a}/records`, { date: '2026-11-05', code: 'LV' })).status).toBe(200); // 当月は続けて記録できる
  });
  it('受給者証番号: 一覧・取得では伏せ、表示は管理者だけ。暗号化して保存し、表記ゆれの二重登録は 409', async () => {
    const w = await world();
    const a = await w.client('山田', 'general1', '1234567890');
    const masked = (await w.staff.get(`/api/clients/${a}`)).body.recipientNo;
    expect(masked).toMatch(/789$|890$/); expect(masked).not.toContain('1234567890');
    expect((await w.staff.get(`/api/clients/${a}?reveal=1`)).status).toBe(403);
    expect((await w.admin.get(`/api/clients/${a}?reveal=1`)).body.recipientNo).toBe('1234567890');
    const stored = w.db.prepare('SELECT recipient_enc, recipient_idx FROM clients WHERE id = ?').get(a) as any;
    expect(JSON.stringify(stored)).not.toContain('1234567890');
    expect((await w.admin.post('/api/clients', { name: '重複', recipientNo: '１２３４-５６７８９０', category: 'welfare', grantedDays: 10 })).status).toBe(409); // 全角・ハイフン
    expect((await w.admin.post('/api/clients', { name: '桁違い', recipientNo: '12345', category: 'welfare', grantedDays: 10 })).status).toBe(422);
    expect((await w.staff.post('/api/clients', { name: 'x', recipientNo: '9999999999', category: 'welfare', grantedDays: 10 })).status).toBe(403);
  });
  it('請求 CSV は管理者だけ(受給者証番号を含む)。式として解釈される文字は無害化される', async () => {
    const w = await world(); await w.setup();
    const a = await w.client('=cmd|calc', 'general1', '1234567890'); await w.serve(a, range(3));
    expect((await w.staff.get('/api/claims/2026-10/csv')).status).toBe(403);
    const csv = (await w.admin.get('/api/claims/2026-10/csv')).body as string;
    expect(csv).toContain('1234567890');
    expect(csv).toContain("'=cmd|calc");
    expect(csv).toContain(',3,3600,39024,3902,35122');
  });
});
