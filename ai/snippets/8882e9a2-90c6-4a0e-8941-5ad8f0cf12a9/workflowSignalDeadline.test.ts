import { describe, expect, it } from 'vitest';
import { settleWorkflowSignal } from './workflowSignalDeadline';

const wait = { id: 'w1', correlation: 'run-1', openedAt: 100, deadline: 200 };
const sig = (id: string, receivedAt: number, digest = `d-${id}`, over: Partial<{ wait: string; correlation: string }> = {}) => ({ id, wait: 'w1', correlation: 'run-1', receivedAt, digest, ...over });

describe('settleWorkflowSignal（外部の通知を期限つきで待つ）', () => {
  it('期限前で通知がなければ waiting、期限に達したら timeout（ちょうどで timeout）', () => {
    expect(settleWorkflowSignal(wait, [], 150)).toEqual({ kind: 'waiting' });
    expect(settleWorkflowSignal(wait, [], 199)).toEqual({ kind: 'waiting' });
    expect(settleWorkflowSignal(wait, [], 200)).toEqual({ kind: 'timeout' });
  });
  it('期限内に届いた通知を received で返す。最初に届いたもの（同時刻は id 順）を採用', () => {
    expect(settleWorkflowSignal(wait, [sig('b', 150), sig('a', 120)], 160)).toEqual({ kind: 'received', id: 'a', digest: 'd-a' });
    expect(settleWorkflowSignal(wait, [sig('b', 150), sig('a', 150)], 160)).toMatchObject({ id: 'a' });
  });
  it('期限ちょうど・期限後に届いた通知、まだ観測していない（watermark より後）通知は採用しない', () => {
    expect(settleWorkflowSignal(wait, [sig('a', 200)], 250)).toEqual({ kind: 'timeout' });
    expect(settleWorkflowSignal(wait, [sig('a', 199)], 250)).toMatchObject({ kind: 'received' });
    expect(settleWorkflowSignal(wait, [sig('a', 180)], 150)).toEqual({ kind: 'waiting' }); // まだ見えていない未来の通知
  });
  it('待ちを開く前（openedAt より前）に届いた通知は無視（古い通知で誤って進まない）', () => {
    expect(settleWorkflowSignal(wait, [sig('old', 99)], 150)).toEqual({ kind: 'waiting' });
    expect(settleWorkflowSignal(wait, [sig('edge', 100)], 150)).toMatchObject({ kind: 'received' });
  });
  it('別の待ち・別の相関 ID の通知は無視する', () => {
    expect(settleWorkflowSignal(wait, [sig('a', 150, 'd', { wait: 'other' }), sig('b', 150, 'd', { correlation: 'run-2' })], 160)).toEqual({ kind: 'waiting' });
  });
  it('同じ通知の重複配信は許し、同じ id で内容が違えば TypeError', () => {
    expect(settleWorkflowSignal(wait, [sig('a', 150), sig('a', 150)], 160)).toMatchObject({ kind: 'received' });
    expect(() => settleWorkflowSignal(wait, [sig('a', 150, 'x'), sig('a', 150, 'y')], 160)).toThrow(TypeError);
    expect(() => settleWorkflowSignal(wait, [sig('a', 150), sig('a', 151)], 160)).toThrow(TypeError);
  });
  it('不正な待ちの設定（期限が開始以前・watermark が開始より前・空の id）・不正な通知は TypeError', () => {
    expect(() => settleWorkflowSignal({ ...wait, deadline: 100 }, [], 150)).toThrow(TypeError);
    expect(() => settleWorkflowSignal(wait, [], 99)).toThrow(TypeError);
    expect(() => settleWorkflowSignal({ ...wait, id: '' }, [], 150)).toThrow(TypeError);
    expect(() => settleWorkflowSignal(wait, [sig('', 150)], 160)).toThrow(TypeError);
    expect(() => settleWorkflowSignal(wait, [sig('a', 150, '')], 160)).toThrow(TypeError);
    expect(() => settleWorkflowSignal(wait, [sig('a', 1.5)], 160)).toThrow(TypeError);
  });
});
