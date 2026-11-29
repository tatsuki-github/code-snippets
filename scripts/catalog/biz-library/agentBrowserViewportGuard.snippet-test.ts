import { describe, expect, it } from 'vitest';
import { planAgentViewportClick } from './agentBrowserViewportGuard';

const view = { tab: 't1', document: 'doc1', revision: 7, width: 1280, height: 720 };

describe('agentBrowserViewportGuard', () => {
  it('観測時と同じ画面ならクリック対象を返す', () => {
    expect(planAgentViewportClick(view, { ...view }, { x: 10, y: 20 })).toEqual({ state: 'ready', target: { tab: 't1', revision: 7, x: 10, y: 20 } });
    expect(planAgentViewportClick(view, view, { x: 1279, y: 719 }).state).toBe('ready');
  });
  it('タブ・文書・版・大きさのどれかが変わっていたら観測し直す', () => {
    for (const change of [{ tab: 't2' }, { document: 'doc2' }, { revision: 8 }, { width: 1000 }, { height: 600 }])
      expect(planAgentViewportClick(view, { ...view, ...change }, { x: 1, y: 1 })).toEqual({ state: 'refresh_required' });
  });
  it('画面の外・整数でない座標は拒否する', () => {
    expect(() => planAgentViewportClick(view, view, { x: 1280, y: 0 })).toThrow(RangeError);
    expect(() => planAgentViewportClick(view, view, { x: 0, y: 720 })).toThrow(RangeError);
    expect(() => planAgentViewportClick(view, view, { x: -1, y: 0 })).toThrow(RangeError);
    expect(() => planAgentViewportClick(view, view, { x: 1.5, y: 0 })).toThrow(RangeError);
  });
  it('観測情報が壊れていれば拒否する', () => {
    expect(() => planAgentViewportClick({ ...view, tab: '' }, view, { x: 1, y: 1 })).toThrow(TypeError);
  });
});
