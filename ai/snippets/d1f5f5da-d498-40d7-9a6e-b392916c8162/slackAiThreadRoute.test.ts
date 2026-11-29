import { describe, expect, it } from 'vitest';
import { routeSlackAiThread } from './slackAiThreadRoute';

const config = { team: 'T1', botUser: 'BOT', channels: new Set(['C1']), threads: new Set([JSON.stringify(['T1', 'C1', '100.000001'])]) };
const ev = (o: Record<string, unknown> = {}) => ({ type: 'app_mention', channel: 'C1', user: 'U1', ts: '200.000002', ...o }) as Parameters<typeof routeSlackAiThread>[1];

describe('routeSlackAiThread（Slack の AI ボットが返信すべきスレッドの判定）', () => {
  it('メンションされたら、そのメッセージを起点（thread_ts がなければ自分の ts）にして応答する', () => {
    expect(routeSlackAiThread('T1', ev(), config)).toEqual({ key: JSON.stringify(['T1', 'C1', '200.000002']), channel: 'C1', threadTs: '200.000002', fromTs: '200.000002' });
  });
  it('メンションがスレッドの中なら、そのスレッドの親（thread_ts）に返信する', () => {
    const r = routeSlackAiThread('T1', ev({ thread_ts: '100.000001' }), config);
    expect(r).toMatchObject({ threadTs: '100.000001', fromTs: '200.000002' });
  });
  it('ボットが参加済みのスレッドへの通常の発言には、メンションなしでも応答する', () => {
    const r = routeSlackAiThread('T1', ev({ type: 'message', thread_ts: '100.000001' }), config);
    expect(r).toMatchObject({ key: JSON.stringify(['T1', 'C1', '100.000001']) });
  });
  it('参加していないスレッド・スレッドの外の通常の発言には応答しない（null）', () => {
    expect(routeSlackAiThread('T1', ev({ type: 'message', thread_ts: '999.000001' }), config)).toBeNull();
    expect(routeSlackAiThread('T1', ev({ type: 'message' }), config)).toBeNull();
  });
  it('他のワークスペース・許可していないチャンネル・ユーザーなし・ボット自身・別のボット・編集などの subtype は無視（ループ防止）', () => {
    expect(routeSlackAiThread('T2', ev(), config)).toBeNull();
    expect(routeSlackAiThread('T1', ev({ channel: 'C9' }), config)).toBeNull();
    expect(routeSlackAiThread('T1', ev({ user: undefined }), config)).toBeNull();
    expect(routeSlackAiThread('T1', ev({ user: 'BOT' }), config)).toBeNull();
    expect(routeSlackAiThread('T1', ev({ bot_id: 'B1' }), config)).toBeNull();
    expect(routeSlackAiThread('T1', ev({ subtype: 'message_changed' }), config)).toBeNull();
  });
  it('対象外のイベント種別（reaction_added など）は無視する', () => {
    expect(routeSlackAiThread('T1', ev({ type: 'reaction_added' }), config)).toBeNull();
  });
  it('ts の形式が不正（桁・小数部）なら TypeError。無視される条件のイベントでは検査しない', () => {
    expect(() => routeSlackAiThread('T1', ev({ ts: '200' }), config)).toThrow(TypeError);
    expect(() => routeSlackAiThread('T1', ev({ ts: '200.1' }), config)).toThrow(TypeError);
    expect(() => routeSlackAiThread('T1', ev({ thread_ts: 'abc' }), config)).toThrow(TypeError);
    expect(routeSlackAiThread('T2', ev({ ts: 'bad' }), config)).toBeNull();
  });
});
