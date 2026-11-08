import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const due = (t: { sla: any }, k: 'firstResponse' | 'resolution') => t.sla[k].dueAt;

describe('SLA の期限', () => {
  it('受付時に優先度ごとの期限が営業時間で決まる(urgent: 初回 1 時間・解決 4 営業時間、昼休みは進まない)', async () => {
    const w = await world('2026-11-09T11:30:00');
    const t = await w.ticket('urgent');
    expect(t.number).toBe('T-202611-00001');
    expect(due(t, 'firstResponse')).toBe('2026-11-09T04:30:00.000Z'); // 11:30 + 30分 + 昼休み + 30分 = 13:30 JST
    expect(due(t, 'resolution')).toBe('2026-11-09T07:30:00.000Z');   // 11:30-12:00 の 30 分 + 13:00 から 3.5 時間 = 16:30 JST
  });
  it('金曜の夕方・祝日をまたぐ受付は、休みの間は進まない(11/20 金 17:30 の high 初回 4 営業時間 → 11/24 火)', async () => {
    const w = await world('2026-11-20T17:30:00');
    const t = await w.ticket('high');
    expect(due(t, 'firstResponse')).toBe('2026-11-24T05:00:00.000Z'); // 17:30-18:00 の 30 分 + 11/23 祝日は休み → 11/24 9:30 から 3.5 時間(昼休みを除く)= 14:00 JST
  });
  it('営業時間外の受付(日曜)は月曜の始業から数える', async () => {
    const w = await world('2026-11-08T15:00:00');
    const t = await w.ticket('urgent');
    expect(due(t, 'firstResponse')).toBe('2026-11-09T01:30:00.000Z'); // 月曜 10:30 JST
  });
  it('受付後に方針(SLA の分数)を変えても、既存の問い合わせの期限は動かない', async () => {
    const w = await world();
    const t = await w.ticket('normal');
    w.db.prepare("UPDATE sla_policies SET first_response_min = 10 WHERE priority = 'normal'").run();
    const again = (await w.c.a1.get(`/api/tickets/${t.id}`)).body.ticket;
    expect(due(again, 'firstResponse')).toBe(due(t, 'firstResponse'));
  });
});

describe('応答・返信待ち・解決', () => {
  it('初回の返信で初回応答が記録される。社内メモは応答に数えない', async () => {
    const w = await world();
    const t = await w.ticket('high');
    await w.c.a1.post(`/api/tickets/${t.id}/reply`, { body: 'メモ', internal: true });
    expect((await w.c.a1.get(`/api/tickets/${t.id}`)).body.ticket.firstResponseAt).toBeNull();
    w.clock.set('2026-11-09T10:30:00');
    const r = (await w.c.a1.post(`/api/tickets/${t.id}/reply`, { body: '確認します' })).body.ticket;
    expect(r.firstResponseAt).toBe('2026-11-09T01:30:00.000Z');
    expect(r.sla.firstResponse).toMatchObject({ done: true, usedMin: 30, breached: false });
  });
  it('期限を過ぎてからの応答は breached。営業時間外の経過は数えない', async () => {
    const w = await world('2026-11-09T17:00:00');
    const t = await w.ticket('urgent'); // 初回 60 分 → 17:00-18:00 で期限ちょうど
    w.clock.set('2026-11-10T09:45:00'); // 翌朝 15 分経過 → 合計 75 分
    const r = (await w.c.a1.post(`/api/tickets/${t.id}/reply`, { body: 'お待たせしました' })).body.ticket;
    expect(r.sla.firstResponse).toMatchObject({ usedMin: 75, breached: true });
    expect(t.sla.firstResponse.breached).toBe(false);
  });
  it('返信待ちの間は時計が止まり、お客様の返信で再開、期限は停止の分だけ後ろへずれる。停止中は期限なし', async () => {
    const w = await world('2026-11-09T10:00:00');
    const t = await w.ticket('high'); // 解決 480 分
    const before = due(t, 'resolution');
    w.clock.set('2026-11-09T11:00:00');
    const p = (await w.c.a1.post(`/api/tickets/${t.id}/reply`, { body: '再起動してください', awaitCustomer: true })).body.ticket;
    expect(p.status).toBe('pending_customer');
    expect(p.sla.resolution).toMatchObject({ dueAt: null, paused: true });
    w.clock.set('2026-11-09T15:00:00');
    expect((await w.c.a1.get(`/api/tickets/${t.id}`)).body.ticket.sla.resolution.usedMin).toBe(60); // 停止中は増えない
    const back = (await w.c.a1.post(`/api/tickets/${t.id}/customer-reply`, { body: '直りました' })).body.ticket;
    expect(back.status).toBe('open');
    expect(back.sla.resolution.paused).toBe(false);
    expect(back.sla.resolution.dueAt).toBe(new Date(Date.parse(before) + 4 * 3600_000).toISOString().replace('Z', 'Z')); // 11:00〜15:00 の 4 時間分(営業時間)後ろへ
  });
  it('返信待ちが二重にならない(待ち中の再度の返信待ちは 409)。解決済みには返信できず、再開すると時計が戻る', async () => {
    const w = await world();
    const t = await w.ticket();
    await w.c.a1.post(`/api/tickets/${t.id}/reply`, { body: 'a', awaitCustomer: true });
    expect((await w.c.a1.post(`/api/tickets/${t.id}/reply`, { body: 'b', awaitCustomer: true })).status).toBe(409);
    expect((await w.c.a1.post(`/api/tickets/${t.id}/resolve`)).body.ticket.status).toBe('resolved');
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM ticket_pauses WHERE to_at IS NULL').get()).toEqual({ n: 0 }); // 解決で停止も閉じる
    expect((await w.c.a1.post(`/api/tickets/${t.id}/reply`, { body: 'c' })).status).toBe(409);
    expect((await w.c.a1.post(`/api/tickets/${t.id}/resolve`)).status).toBe(409);
    const re = (await w.c.a1.post(`/api/tickets/${t.id}/reopen`)).body.ticket;
    expect(re).toMatchObject({ status: 'open', resolvedAt: null });
  });
  it('解決時刻で解決の SLA を判定し、初回応答が無いまま解決した場合は解決時刻を初回応答とする', async () => {
    const w = await world();
    const t = await w.ticket('low');
    w.clock.set('2026-11-09T14:00:00');
    const r = (await w.c.a1.post(`/api/tickets/${t.id}/resolve`)).body.ticket;
    expect(r.firstResponseAt).toBe(r.resolvedAt);
    expect(r.sla.resolution).toMatchObject({ done: true, breached: false });
  });
});

describe('エスカレーション・権限', () => {
  it('期限が近い・超過した未完了の問い合わせを、残り時間の少ない順に返す。返信待ち(停止中)と対応済みは含めない', async () => {
    const w = await world();
    const urgent = await w.ticket('urgent', '緊急');
    const normal = await w.ticket('normal', '通常');
    const waiting = await w.ticket('urgent', '待ち');
    await w.c.a1.post(`/api/tickets/${waiting.id}/reply`, { body: 'x', awaitCustomer: true });
    w.clock.set('2026-11-09T10:50:00');
    const list = (await w.c.mgr.get('/api/tickets/at-risk?withinMin=30')).body.tickets;
    expect(list.map((x: { number: string; kind: string; remainingMin: number }) => [x.number, x.kind, x.remainingMin])).toEqual([[urgent.number, 'first_response', 10]]);
    w.clock.set('2026-11-09T11:30:00');
    const late = (await w.c.mgr.get('/api/tickets/at-risk?withinMin=0')).body.tickets;
    expect(late[0]).toMatchObject({ number: urgent.number, kind: 'first_response', remainingMin: -30 });
    expect(late.some((x: { number: string }) => x.number === normal.number)).toBe(false);
    expect(late.some((x: { number: string; kind: string }) => x.number === waiting.number && x.kind === 'first_response')).toBe(false);
    await w.c.a1.post(`/api/tickets/${urgent.id}/reply`, { body: '対応中' });
    expect((await w.c.mgr.get('/api/tickets/at-risk?withinMin=0')).body.tickets.some((x: { number: string; kind: string }) => x.number === urgent.number && x.kind === 'first_response')).toBe(false);
  });
  it('担当の付け替えはマネージャーのみ。履歴は監査ログに残る。エージェントはエスカレーション一覧を見られない', async () => {
    const w = await world();
    const t = await w.ticket();
    const a2 = w.userId('a2@x.example.com');
    expect((await w.c.a1.post(`/api/tickets/${t.id}/reassign`, { assignee: a2 })).status).toBe(403);
    expect((await w.c.mgr.post(`/api/tickets/${t.id}/reassign`, { assignee: a2 })).body.ticket.assignee).toBe(a2);
    expect((await w.c.mgr.post(`/api/tickets/${t.id}/reassign`, { assignee: 9999 })).status).toBe(422);
    expect(w.db.prepare("SELECT actor, new_values FROM audit_log WHERE table_name = 'tickets' ORDER BY id DESC LIMIT 1").get()).toMatchObject({ actor: `user:${w.userId('mgr@x.example.com')}` });
    expect((await w.c.a1.get('/api/tickets/at-risk')).status).toBe(403);
  });
});
