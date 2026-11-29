import { describe, expect, it } from 'vitest';
import { decideContainerStop } from './dockerJobDeadlineSignal';

const run = (over = {}) => ({ attempt: 1, deadline: 1000, stoppedAt: null as number | null, finished: false, ...over });

describe('dockerJobDeadlineSignal', () => {
  it('締め切り前は待ち、締め切り（ちょうどを含む）かキャンセルで stop（SIGTERM などの穏やかな停止）', () => {
    expect(decideContainerStop(run(), 1, 999, 100, false)).toBe('wait');
    expect(decideContainerStop(run(), 1, 1000, 100, false)).toBe('stop');
    expect(decideContainerStop(run(), 1, 10, 100, true)).toBe('stop');
  });
  it('停止を送った後は、猶予の間は待ち、猶予を過ぎたら kill', () => {
    expect(decideContainerStop(run({ stoppedAt: 1000 }), 1, 1099, 100, false)).toBe('wait');
    expect(decideContainerStop(run({ stoppedAt: 1000 }), 1, 1100, 100, false)).toBe('kill');
  });
  it('終了済み・別の試行（古いタイマー）は何もしない', () => {
    expect(decideContainerStop(run({ finished: true }), 1, 5000, 100, true)).toBe('ignore');
    expect(decideContainerStop(run({ attempt: 2 }), 1, 5000, 100, true)).toBe('ignore');
  });
  it('時刻の整合が取れない入力（未来の停止時刻・不正な値）は拒否する', () => {
    expect(() => decideContainerStop(run({ stoppedAt: 2000 }), 1, 1000, 100, false)).toThrow(RangeError);
    expect(() => decideContainerStop(run(), 0, 1000, 100, false)).toThrow(RangeError);
    expect(() => decideContainerStop(run(), 1, 1000, 0, false)).toThrow(RangeError);
    expect(() => decideContainerStop(run({ deadline: 1.5 }), 1, 1000, 100, false)).toThrow(RangeError);
  });
});
