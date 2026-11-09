import { describe, expect, it } from 'vitest';
import { world } from './helpers';

// 2026-11-09(月)10:00 を現在とする。11/10 火、11/11 水、11/21 土、11/23 月(勤労感謝の日)
describe('候補枠の検索', () => {
  it('面接官の予定と候補者の都合の共通部分から、前後 15 分の余裕を見て 30 分刻みで挙げる', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.iv('A'); const b = await w.iv('B');
    await w.op.post(`/api/interviewers/${a}/busy`, { start: '2026-11-10T10:00:00+09:00', end: '2026-11-10T12:00:00+09:00' });
    await w.op.post(`/api/interviewers/${b}/busy`, { start: '2026-11-10T13:00:00+09:00', end: '2026-11-10T15:00:00+09:00' });
    const c = await w.cand([w.day('10', '09:00', '16:00')]);
    const r = await w.suggest(`candidateId=${c}&interviewers=${a},${b}&durationMin=60&from=2026-11-10&to=2026-11-10&limit=20`);
    // 共通の空きは 9:00-10:00・12:00-13:00・15:00-16:00。60 分 + 前後 15 分 = 90 分が入る空きは無い
    expect(r.body).toEqual([]);
    const wide = await w.cand([w.day('10', '09:00', '18:00')], '広い');
    const ok = await w.suggest(`candidateId=${wide}&interviewers=${a},${b}&durationMin=30&from=2026-11-10&to=2026-11-10&limit=20`);
    // B の 9:00-9:30 の予定も足したので、共通の空きは 9:30-10:00・12:00-13:00・15:00-18:00。30 分 + 前後 15 分 = 60 分のうち、
    // 12:00-13:00 は開始が 12:15 のときだけ入る(:00/:30 の刻みには無い)ので候補に出ない。15:00-18:00 は 15:30 から 17:00 まで
    expect(ok.body.map((s: any) => w.hhmm(s.start))).toEqual(['11-10 15:30', '11-10 16:00', '11-10 16:30', '11-10 17:00']);
  });
  it('土日祝は営業日でないので候補に出ない。過去の時刻は出ない', async () => {
    const w = await world('2026-11-20T10:00:00');
    const a = await w.iv('A');
    const c = await w.cand([{ start: '2026-11-20T00:00:00+09:00', end: '2026-11-25T00:00:00+09:00' }]);
    const r = await w.suggest(`candidateId=${c}&interviewers=${a}&durationMin=30&from=2026-11-20&to=2026-11-24&limit=500`);
    const days = new Set(r.body.map((s: any) => w.hhmm(s.start).slice(0, 5)));
    expect([...days]).toEqual(['11-20', '11-24']); // 11/21 土・11/22 日・11/23 祝(勤労感謝の日)は無し
    expect(r.body.every((s: any) => new Date(s.start).getTime() >= new Date('2026-11-20T10:00:00+09:00').getTime())).toBe(true);
  });
  it('オプションの面接官が出られる枠を先に挙げる。期間が 14 日を超えると 422', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.iv('A'); const o = await w.iv('オプション');
    await w.op.post(`/api/interviewers/${o}/busy`, { start: '2026-11-10T09:00:00+09:00', end: '2026-11-10T15:00:00+09:00' });
    const c = await w.cand([w.day('10')]);
    const r = await w.suggest(`candidateId=${c}&interviewers=${a}&optional=${o}&durationMin=60&from=2026-11-10&to=2026-11-10&limit=3`);
    expect(r.body[0]).toMatchObject({ attendees: ['candidate', `i${a}`, `i${o}`].sort(), missingOptional: [] });
    expect(w.hhmm(r.body[0].start)).toBe('11-10 15:30');
    expect((await w.suggest(`candidateId=${c}&interviewers=${a}&durationMin=60&from=2026-11-10&to=2026-12-10`)).status).toBe(422);
    expect((await w.suggest(`candidateId=${c}&durationMin=60`)).status).toBe(422);
    expect((await w.suggest(`candidateId=999&interviewers=${a}&durationMin=60`)).status).toBe(404);
  });
});

describe('仮押さえと確定', () => {
  it('仮押さえ中の枠は他の候補者の調整に出ない。確定でき、取り消すと枠が戻る', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.iv('A');
    const c1 = await w.cand([w.day('10')]); const c2 = await w.cand([w.day('10')], '候補者 2');
    const slots = (await w.suggest(`candidateId=${c1}&interviewers=${a}&durationMin=60&from=2026-11-10&to=2026-11-10&limit=100`)).body;
    const first = slots[0].start;
    const p = await w.op.post('/api/interviews', { candidateId: c1, interviewerIds: [a], start: first, durationMin: 60 });
    expect(p.status).toBe(201);
    expect(p.body.status).toBe('proposed');
    // 同じ枠は別の候補者にも出ない(前後の余裕を含めて重ならない時刻だけ残る)
    const after = (await w.suggest(`candidateId=${c2}&interviewers=${a}&durationMin=60&from=2026-11-10&to=2026-11-10&limit=100`)).body.map((s: any) => s.start);
    expect(after).not.toContain(first);
    expect((await w.op.post('/api/interviews', { candidateId: c2, interviewerIds: [a], start: first, durationMin: 60 })).status).toBe(409);
    expect((await w.op.post(`/api/interviews/${p.body.id}/confirm`)).body.status).toBe('confirmed');
    expect((await w.op.post(`/api/interviews/${p.body.id}/confirm`)).status).toBe(409);
    expect((await w.op.post(`/api/interviews/${p.body.id}/cancel`)).body.status).toBe('cancelled');
    expect((await w.op.post('/api/interviews', { candidateId: c2, interviewerIds: [a], start: first, durationMin: 60 })).status).toBe(201);
  });
  it('仮押さえは 24 時間で切れて枠が戻る。期限切れの確定は、その間に埋まっていなければ通る', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.iv('A');
    const c1 = await w.cand([w.day('12')]); const c2 = await w.cand([w.day('12')], '候補者 2');
    const slots = (await w.suggest(`candidateId=${c1}&interviewers=${a}&durationMin=60&from=2026-11-12&to=2026-11-12&limit=100`)).body;
    const p = await w.op.post('/api/interviews', { candidateId: c1, interviewerIds: [a], start: slots[0].start, durationMin: 60 });
    w.clock.set('2026-11-10T10:00:01');
    expect((await w.op.get(`/api/interviews/${p.body.id}`)).body.status).toBe('expired');
    expect((await w.suggest(`candidateId=${c2}&interviewers=${a}&durationMin=60&from=2026-11-12&to=2026-11-12&limit=100`)).body.map((s: any) => s.start)).toContain(slots[0].start);
    // 期限切れのあと他の候補者が同じ枠を取ったら、元の確定はできない
    expect((await w.op.post('/api/interviews', { candidateId: c2, interviewerIds: [a], start: slots[0].start, durationMin: 60 })).status).toBe(201);
    expect((await w.op.post(`/api/interviews/${p.body.id}/confirm`)).status).toBe(409);
  });
  it('面接官が重複・存在しない候補者や面接は 4xx', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.iv('A');
    const c = await w.cand([w.day('10')]);
    expect((await w.op.post('/api/interviews', { candidateId: c, interviewerIds: [a, a], start: '2026-11-10T09:00:00+09:00', durationMin: 60 })).status).toBe(422);
    expect((await w.op.post('/api/interviews', { candidateId: 999, interviewerIds: [a], start: '2026-11-10T09:00:00+09:00', durationMin: 60 })).status).toBe(404);
    expect((await w.op.get('/api/interviews/00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });
});
