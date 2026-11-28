'use client';
/**
 * Supabase Realtime の postgres_changes を購読し、テーブルの行を React の状態に反映するフック（と presence の例）。
 * - 購読が SUBSCRIBED になるたびに fetchRows で取り直す（初回と、切断からの再接続時の取りこぼしを埋める）。
 *   取り直しの最中に届いた変更は控えておき、取得結果の上に適用し直す。
 * - INSERT / UPDATE は主キーで置き換え、DELETE は主キーで取り除く。sort を渡すと並べ直す。
 * - アンマウント・条件の変更で removeChannel し、遅れて返ってきた取得結果は捨てる（AbortSignal も渡す）。
 * 前提・注意:
 * - テーブルを supabase_realtime の publication に入れる（alter publication supabase_realtime add table public.projects;）。
 * - RLS が効く（ログイン中の利用者が select できる行の変更だけが届く）。ブラウザーのクライアント（publishable キー）で使う。
 * - DELETE には filter が効かず、old には主キーしか入らない（replica identity full にすれば全列）。主キーで消すだけなので
 *   他テナントの DELETE が届いても一覧にない行は変わらない。
 * - 変更の配信は「行ごとに RLS を評価」するため、購読者が多い表では負荷が高い。多いなら Broadcast を検討する。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel, RealtimePostgresChangesPayload, SupabaseClient } from '@supabase/supabase-js';

export type RowLike = Record<string, unknown>;
/** フックが使うクライアントの部分（テストでは偽物を渡せる）。 */
export type RealtimeClientLike = Pick<SupabaseClient, 'channel' | 'removeChannel'>;
export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting' | 'error' | 'closed';

/** postgres_changes の filter（列=eq.値）を安全に組み立てる。 */
export function eqFilter(column: string, value: string | number): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(column)) throw new Error(`列名が不正です: ${column}`);
  const v = String(value);
  if (/[,()]/.test(v)) throw new Error('filter の値に , ( ) は使えません');
  return `${column}=eq.${v}`;
}

/** 変更 1 件を行の配列に反映する（純粋関数）。 */
export function applyChange<Row extends RowLike>(rows: Row[], payload: RealtimePostgresChangesPayload<Row>, primaryKey: keyof Row & string): Row[] {
  if (payload.eventType === 'DELETE') {
    const id = (payload.old as Partial<Row>)[primaryKey];
    return id === undefined ? rows : rows.filter((r) => r[primaryKey] !== id);
  }
  const row = payload.new as Row;
  const i = rows.findIndex((r) => r[primaryKey] === row[primaryKey]);
  if (i === -1) return [...rows, row];
  const next = rows.slice();
  next[i] = row;
  return next;
}

export interface UseRealtimeTableOptions<Row extends RowLike> {
  client: RealtimeClientLike;
  table: string;
  schema?: string;
  /** 例: eqFilter('organization_id', orgId)。fetchRows の絞り込みと必ずそろえる。 */
  filter?: string;
  /** 初回と再接続時の取得。購読と同じ条件で絞る。 */
  fetchRows: (signal: AbortSignal) => Promise<Row[]>;
  primaryKey?: keyof Row & string;
  sort?: (a: Row, b: Row) => number;
  /** false の間は購読しない（ログイン前など）。 */
  enabled?: boolean;
  onError?: (error: Error) => void;
}

export interface UseRealtimeTableResult<Row> {
  rows: Row[];
  status: RealtimeStatus;
  error: Error | null;
  /** 手動で取り直す（画面の再表示時など）。 */
  refetch: () => void;
}

export function useRealtimeTable<Row extends RowLike>(options: UseRealtimeTableOptions<Row>): UseRealtimeTableResult<Row> {
  const { client, table, schema = 'public', filter, primaryKey = 'id' as keyof Row & string, enabled = true } = options;
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<RealtimeStatus>('connecting');
  const [error, setError] = useState<Error | null>(null);
  // 毎回変わる関数は ref で最新を持ち、購読のやり直しを起こさない
  const latest = useRef(options);
  latest.current = options;
  const refetchRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!enabled) {
      setStatus('closed');
      return;
    }
    let disposed = false;
    let controller: AbortController | null = null;
    let buffer: RealtimePostgresChangesPayload<Row>[] | null = null;
    let everLive = false;
    const sorted = (list: Row[]) => (latest.current.sort ? list.slice().sort(latest.current.sort) : list);
    const fail = (e: unknown) => {
      const err = e instanceof Error ? e : new Error(String(e));
      setError(err);
      latest.current.onError?.(err);
    };

    const load = async () => {
      controller?.abort();
      const ac = new AbortController();
      controller = ac;
      buffer = [];
      try {
        const fetched = await latest.current.fetchRows(ac.signal);
        if (disposed || ac.signal.aborted) return;
        const pending = buffer ?? [];
        buffer = null;
        setRows(sorted(pending.reduce((acc, p) => applyChange(acc, p, primaryKey), fetched)));
        setError(null);
      } catch (e) {
        buffer = null;
        if (!disposed && !ac.signal.aborted) fail(e);
      }
    };
    refetchRef.current = () => void load();

    const channelName = `rt:${schema}:${table}:${filter ?? '*'}:${Math.random().toString(36).slice(2, 10)}`;
    const channel: RealtimeChannel = client
      .channel(channelName)
      .on<Row>('postgres_changes', { event: '*', schema, table, ...(filter ? { filter } : {}) }, (payload) => {
        if (disposed) return;
        if (buffer) buffer.push(payload);
        setRows((prev) => sorted(applyChange(prev, payload, primaryKey)));
      })
      .subscribe((state, err) => {
        if (disposed) return;
        if (state === 'SUBSCRIBED') {
          everLive = true;
          setStatus('live');
          void load();
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
          // realtime-js が自動で再接続し、つながれば再び SUBSCRIBED が来る
          setStatus(everLive ? 'reconnecting' : 'error');
          if (err) fail(err);
        } else if (state === 'CLOSED') {
          setStatus('closed');
        }
      });

    return () => {
      disposed = true;
      controller?.abort();
      refetchRef.current = () => {};
      void client.removeChannel(channel);
    };
  }, [client, table, schema, filter, primaryKey, enabled]);

  const refetch = useCallback(() => refetchRef.current(), []);
  return { rows, status, error, refetch };
}

export interface PresenceMember<Meta> {
  key: string;
  metas: Meta[];
}

/**
 * presence の例: 同じ room を開いている利用者の一覧。key には利用者の ID を使う（同じ人の複数タブは metas にまとまる）。
 * meta に個人情報を入れない（同じ room の全員に配られる）。private チャンネルにするなら realtime.messages の RLS が要る。
 */
export function useRoomPresence<Meta extends RowLike>(options: { client: RealtimeClientLike; room: string; key: string; meta: Meta; enabled?: boolean }): PresenceMember<Meta>[] {
  const { client, room, key, enabled = true } = options;
  const [members, setMembers] = useState<PresenceMember<Meta>[]>([]);
  const metaRef = useRef(options.meta);
  metaRef.current = options.meta;

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    const channel = client.channel(`presence:${room}`, { config: { presence: { key, enabled: true } } });
    channel
      .on('presence', { event: 'sync' }, () => {
        if (disposed) return;
        const state = channel.presenceState<Meta>();
        setMembers(
          Object.entries(state)
            .map(([k, metas]) => ({ key: k, metas: metas.map(({ presence_ref: _ref, ...m }) => m as unknown as Meta) }))
            .sort((a, b) => a.key.localeCompare(b.key)),
        );
      })
      .subscribe((state) => {
        if (state === 'SUBSCRIBED' && !disposed) void channel.track(metaRef.current);
      });
    return () => {
      disposed = true;
      // チャンネルを外せば presence からも抜ける（他の参加者には leave が届く）
      void client.removeChannel(channel);
    };
  }, [client, room, key, enabled]);

  return members;
}
