// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { applyChange, eqFilter, useRealtimeTable, useRoomPresence, type RealtimeClientLike } from './useRealtimeTable';

type Row = { id: string; name: string };
type Status = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

/** 偽の RealtimeChannel。on で登録された関数を覚え、テストから変更・状態を流す。 */
function fakeClient() {
  const channels: FakeChannel[] = [];
  class FakeChannel {
    handlers: { type: string; filter: Record<string, unknown>; cb: (p?: unknown) => void }[] = [];
    statusCb: ((s: Status, e?: Error) => void) | undefined;
    tracked: unknown[] = [];
    presence: Record<string, ({ presence_ref: string } & Record<string, unknown>)[]> = {};
    removed = false;
    constructor(public name: string, public opts?: unknown) {}
    on(type: string, filter: Record<string, unknown>, cb: (p?: unknown) => void) {
      this.handlers.push({ type, filter, cb });
      return this;
    }
    subscribe(cb: (s: Status, e?: Error) => void) {
      this.statusCb = cb;
      return this;
    }
    presenceState() {
      return this.presence;
    }
    async track(meta: unknown) {
      this.tracked.push(meta);
      return 'ok';
    }
    emit(type: string, payload?: unknown) {
      for (const h of this.handlers.filter((x) => x.type === type)) h.cb(payload);
    }
  }
  const client = {
    channel: vi.fn((name: string, opts?: unknown) => {
      const c = new FakeChannel(name, opts);
      channels.push(c);
      return c;
    }),
    removeChannel: vi.fn(async (c: FakeChannel) => {
      c.removed = true;
      return 'ok' as const;
    }),
  };
  return { client: client as unknown as RealtimeClientLike, raw: client, channels };
}
const change = (eventType: 'INSERT' | 'UPDATE' | 'DELETE', row: Partial<Row>) => ({
  schema: 'public',
  table: 'projects',
  commit_timestamp: '',
  errors: [],
  eventType,
  new: eventType === 'DELETE' ? {} : row,
  old: eventType === 'DELETE' ? row : {},
});
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};

describe('applyChange / eqFilter', () => {
  it('INSERT は追加、UPDATE は置き換え、DELETE は主キーで削除', () => {
    let rows: Row[] = [{ id: '1', name: 'a' }];
    rows = applyChange(rows, change('INSERT', { id: '2', name: 'b' }) as never, 'id');
    rows = applyChange(rows, change('UPDATE', { id: '1', name: 'a2' }) as never, 'id');
    expect(rows).toEqual([{ id: '1', name: 'a2' }, { id: '2', name: 'b' }]);
    rows = applyChange(rows, change('DELETE', { id: '2' }) as never, 'id');
    expect(rows).toEqual([{ id: '1', name: 'a2' }]);
    // 一覧にない行の DELETE（他テナントなど）は何も変えない
    expect(applyChange(rows, change('DELETE', { id: 'x' }) as never, 'id')).toEqual(rows);
    // 既にある行の INSERT（取り直しと重なった）は置き換え
    expect(applyChange(rows, change('INSERT', { id: '1', name: 'a3' }) as never, 'id')).toEqual([{ id: '1', name: 'a3' }]);
  });
  it('filter を安全に組み立てる', () => {
    expect(eqFilter('organization_id', 'abc')).toBe('organization_id=eq.abc');
    expect(() => eqFilter('bad;col', 'x')).toThrow();
    expect(() => eqFilter('id', '1,2')).toThrow();
  });
});

describe('useRealtimeTable', () => {
  it('SUBSCRIBED で取得し、変更を反映し、unmount で removeChannel', async () => {
    const { client, raw, channels } = fakeClient();
    const fetchRows = vi.fn(async () => [{ id: '1', name: 'a' }]);
    const { result, unmount } = renderHook(() =>
      useRealtimeTable<Row>({ client, table: 'projects', filter: 'org_id=eq.o1', fetchRows, sort: (a, b) => a.id.localeCompare(b.id) }),
    );
    const ch = channels[0]!;
    expect(ch.handlers[0]!.filter).toEqual({ event: '*', schema: 'public', table: 'projects', filter: 'org_id=eq.o1' });
    expect(result.current.status).toBe('connecting');
    act(() => ch.statusCb!('SUBSCRIBED'));
    await waitFor(() => expect(result.current.rows).toEqual([{ id: '1', name: 'a' }]));
    expect(result.current.status).toBe('live');

    act(() => ch.emit('postgres_changes', change('INSERT', { id: '0', name: 'z' })));
    act(() => ch.emit('postgres_changes', change('UPDATE', { id: '1', name: 'a2' })));
    expect(result.current.rows).toEqual([{ id: '0', name: 'z' }, { id: '1', name: 'a2' }]);
    act(() => ch.emit('postgres_changes', change('DELETE', { id: '0' })));
    expect(result.current.rows).toEqual([{ id: '1', name: 'a2' }]);

    unmount();
    expect(raw.removeChannel).toHaveBeenCalledWith(ch);
  });

  it('再接続（エラーの後の SUBSCRIBED）で取り直し、取得中に届いた変更を上に適用する', async () => {
    const { client, channels } = fakeClient();
    let call = 0;
    const second = deferred<Row[]>();
    const fetchRows = vi.fn(async () => (++call === 1 ? [{ id: '1', name: 'a' }] : second.promise));
    const onError = vi.fn();
    const { result } = renderHook(() => useRealtimeTable<Row>({ client, table: 'projects', fetchRows, onError }));
    const ch = channels[0]!;
    act(() => ch.statusCb!('SUBSCRIBED'));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));

    act(() => ch.statusCb!('CHANNEL_ERROR', new Error('socket closed')));
    expect(result.current.status).toBe('reconnecting');
    expect(onError).toHaveBeenCalled();

    act(() => ch.statusCb!('SUBSCRIBED'));
    // 取得の途中で届いた変更
    act(() => ch.emit('postgres_changes', change('INSERT', { id: '3', name: 'c' })));
    await act(async () => second.resolve([{ id: '1', name: 'a' }, { id: '2', name: 'b' }]));
    expect(fetchRows).toHaveBeenCalledTimes(2);
    expect(result.current.rows.map((r) => r.id)).toEqual(['1', '2', '3']);
    expect(result.current.status).toBe('live');
    expect(result.current.error).toBeNull();
  });

  it('取得の失敗は error に入り、unmount 後に返った結果は捨てる', async () => {
    const { client, channels } = fakeClient();
    const fetchRows = vi.fn(async () => Promise.reject(new Error('permission denied')));
    const { result } = renderHook(() => useRealtimeTable<Row>({ client, table: 'projects', fetchRows }));
    act(() => channels[0]!.statusCb!('SUBSCRIBED'));
    await waitFor(() => expect(result.current.error?.message).toBe('permission denied'));

    const slow = deferred<Row[]>();
    const f2 = fakeClient();
    let signal: AbortSignal | undefined;
    const hook = renderHook(() =>
      useRealtimeTable<Row>({
        client: f2.client,
        table: 'projects',
        fetchRows: (s) => {
          signal = s;
          return slow.promise;
        },
      }),
    );
    act(() => f2.channels[0]!.statusCb!('SUBSCRIBED'));
    hook.unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => slow.resolve([{ id: '9', name: 'late' }]));
    expect(hook.result.current.rows).toEqual([]);
  });

  it('enabled: false なら購読しない。filter が変われば購読し直す', () => {
    const { client, raw, channels } = fakeClient();
    const fetchRows = async () => [];
    const { rerender, result } = renderHook((p: { enabled: boolean; filter: string }) => useRealtimeTable<Row>({ client, table: 'projects', fetchRows, ...p }), {
      initialProps: { enabled: false, filter: 'org_id=eq.a' },
    });
    expect(raw.channel).not.toHaveBeenCalled();
    expect(result.current.status).toBe('closed');
    rerender({ enabled: true, filter: 'org_id=eq.a' });
    rerender({ enabled: true, filter: 'org_id=eq.b' });
    expect(channels).toHaveLength(2);
    expect(channels[0]!.removed).toBe(true);
    expect(channels[1]!.handlers[0]!.filter.filter).toBe('org_id=eq.b');
  });
});

describe('useRoomPresence', () => {
  it('SUBSCRIBED で自分を track し、sync で参加者の一覧を返す', () => {
    const { client, raw, channels } = fakeClient();
    const { result, unmount } = renderHook(() => useRoomPresence({ client, room: 'org:1', key: 'user-a', meta: { name: 'A' } }));
    const ch = channels[0]!;
    expect(ch.name).toBe('presence:org:1');
    expect(ch.opts).toEqual({ config: { presence: { key: 'user-a', enabled: true } } });
    act(() => ch.statusCb!('SUBSCRIBED'));
    expect(ch.tracked).toEqual([{ name: 'A' }]);
    ch.presence = { 'user-b': [{ presence_ref: 'r2', name: 'B' }], 'user-a': [{ presence_ref: 'r1', name: 'A' }] };
    act(() => ch.emit('presence'));
    expect(result.current).toEqual([
      { key: 'user-a', metas: [{ name: 'A' }] },
      { key: 'user-b', metas: [{ name: 'B' }] },
    ]);
    unmount();
    expect(raw.removeChannel).toHaveBeenCalledWith(ch);
  });
});
