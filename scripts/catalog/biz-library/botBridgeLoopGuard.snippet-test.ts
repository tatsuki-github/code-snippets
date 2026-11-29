import { describe, expect, it } from 'vitest';
import { guardBotBridge } from './botBridgeLoopGuard';

const allowed = new Set(['slack', 'teams', 'line']);

describe('botBridgeLoopGuard', () => {
  it('許可された宛先へ転送し、経路に追記する（元の配列は変えない）', () => {
    const env = { root: 'm1', hops: ['slack'] };
    expect(guardBotBridge(env, 'teams', allowed)).toEqual({ kind: 'forward', root: 'm1', hops: ['slack', 'teams'] });
    expect(env.hops).toEqual(['slack']);
  });
  it('許可されていない宛先は止める', () => {
    expect(guardBotBridge({ root: 'm1', hops: [] }, 'discord', allowed)).toEqual({ kind: 'stop', reason: 'destination' });
  });
  it('すでに通った宛先（ループ）と、ホップ数の上限で止める', () => {
    expect(guardBotBridge({ root: 'm1', hops: ['slack', 'teams'] }, 'slack', allowed)).toEqual({ kind: 'stop', reason: 'loop' });
    expect(guardBotBridge({ root: 'm1', hops: ['a', 'b'] }, 'line', allowed, 2)).toEqual({ kind: 'stop', reason: 'loop' });
    expect(guardBotBridge({ root: 'm1', hops: ['a'] }, 'line', allowed, 2)).toMatchObject({ kind: 'forward' });
  });
  it('壊れた封筒・不正な上限は拒否する', () => {
    expect(() => guardBotBridge({ root: '', hops: [] }, 'slack', allowed)).toThrow(TypeError);
    expect(() => guardBotBridge({ root: 'm', hops: ['a', 'a'] }, 'slack', allowed)).toThrow(TypeError);
    expect(() => guardBotBridge({ root: 'm', hops: [] }, 'slack', allowed, 0)).toThrow(TypeError);
    expect(() => guardBotBridge({ root: 'm', hops: [] }, 'slack', allowed, 21)).toThrow(TypeError);
  });
});
