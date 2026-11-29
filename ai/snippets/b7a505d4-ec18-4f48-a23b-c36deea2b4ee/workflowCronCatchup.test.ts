import { describe, expect, it } from 'vitest';
import { planWorkflowCronCatchup } from './workflowCronCatchup';

const utc = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi);

describe('planWorkflowCronCatchup（止まっていた間に実行されるはずだった回を洗い出す）', () => {
  it('毎日 09:00（UTC）: 期間内の各回を、予定時刻と一意なキーつきで返す（終了時刻ちょうどを含む）', () => {
    const r = planWorkflowCronCatchup('daily-bot', '0 9 * * *', utc(2026, 4, 1), utc(2026, 4, 4, 9));
    expect(r.jobs.map((j) => j.scheduledAt)).toEqual([utc(2026, 4, 1, 9), utc(2026, 4, 2, 9), utc(2026, 4, 3, 9), utc(2026, 4, 4, 9)]);
    expect(r.jobs[0]!.key).toBe(JSON.stringify(['daily-bot', utc(2026, 4, 1, 9)]));
    expect(r.truncated).toBe(false);
    expect(r.checkpoint).toBe(utc(2026, 4, 4, 9));
  });
  it('開始時刻ちょうどの回は含まない（すでに処理済みの回を重ねない）', () => {
    const r = planWorkflowCronCatchup('w', '0 9 * * *', utc(2026, 4, 1, 9), utc(2026, 4, 2, 9));
    expect(r.jobs.map((j) => j.scheduledAt)).toEqual([utc(2026, 4, 2, 9)]);
  });
  it('件数の上限（limit）で打ち切り、まだ残りがあれば truncated。次はチェックポイントから続ける', () => {
    const first = planWorkflowCronCatchup('w', '0 9 * * *', utc(2026, 4, 1), utc(2026, 4, 10, 9), 3);
    expect(first.jobs).toHaveLength(3);
    expect(first.truncated).toBe(true);
    expect(first.checkpoint).toBe(utc(2026, 4, 3, 9));
    const rest = planWorkflowCronCatchup('w', '0 9 * * *', first.checkpoint, utc(2026, 4, 10, 9), 100);
    expect(rest.jobs.map((j) => j.scheduledAt)).toEqual([4, 5, 6, 7, 8, 9, 10].map((d) => utc(2026, 4, d, 9)));
    expect(rest.truncated).toBe(false);
  });
  it('ちょうど limit 件で終わる場合は truncated ではない', () => {
    expect(planWorkflowCronCatchup('w', '0 9 * * *', utc(2026, 4, 1), utc(2026, 4, 3, 9), 3).truncated).toBe(false);
  });
  it('期間内に回がなければ空で、チェックポイントは開始時刻のまま', () => {
    const r = planWorkflowCronCatchup('w', '0 9 * * *', utc(2026, 4, 1, 10), utc(2026, 4, 2, 8));
    expect(r).toEqual({ jobs: [], truncated: false, checkpoint: utc(2026, 4, 1, 10) });
  });
  it('毎時・15 分おきなどの式にも使える。ワークフロー名が違えばキーも違う', () => {
    const r = planWorkflowCronCatchup('a', '*/15 * * * *', utc(2026, 4, 1), utc(2026, 4, 1, 1));
    expect(r.jobs).toHaveLength(4); // 00:15・00:30・00:45・01:00（開始の 00:00 は含まない）
    expect(r.jobs[0]!.scheduledAt).toBe(utc(2026, 4, 1, 0, 15));
    expect(planWorkflowCronCatchup('b', '0 9 * * *', utc(2026, 4, 1), utc(2026, 4, 2))[0 as never]).toBeUndefined();
    expect(planWorkflowCronCatchup('a', '0 9 * * *', utc(2026, 4, 1), utc(2026, 4, 2)).jobs[0]!.key).not.toBe(planWorkflowCronCatchup('b', '0 9 * * *', utc(2026, 4, 1), utc(2026, 4, 2)).jobs[0]!.key);
  });
  it('不正な窓（終了が開始より前・limit の範囲外・ワークフロー名なし・非整数）は RangeError', () => {
    expect(() => planWorkflowCronCatchup('w', '0 9 * * *', 10, 5)).toThrow(RangeError);
    expect(() => planWorkflowCronCatchup('w', '0 9 * * *', 0, 10, 0)).toThrow(RangeError);
    expect(() => planWorkflowCronCatchup('w', '0 9 * * *', 0, 10, 101)).toThrow(RangeError);
    expect(() => planWorkflowCronCatchup('', '0 9 * * *', 0, 10)).toThrow(RangeError);
    expect(() => planWorkflowCronCatchup('w', '0 9 * * *', 0.5, 10)).toThrow(RangeError);
  });
});
