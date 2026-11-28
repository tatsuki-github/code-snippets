/**
 * 使用例: テナントの案件一覧をリアルタイムに更新し、同じ画面を開いている人を表示する（クライアント コンポーネント）。
 * 事前に SQL エディターで:
 *   alter publication supabase_realtime add table public.projects;
 *   -- DELETE で全列がほしいなら（WAL が増える）: alter table public.projects replica identity full;
 * RLS: projects の select ポリシーで、所属テナントの行だけが見えるようにしておく（届く変更もそれで絞られる）。
 */
'use client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { eqFilter, useRealtimeTable, useRoomPresence } from './useRealtimeTable';

type ProjectRow = { id: string; organization_id: string; name: string; status: 'active' | 'archived'; created_at: string };

/**
 * supabase はブラウザー用のクライアント（@supabase/ssr の createBrowserClient。supabaseClients スニペットの
 * createSupabaseBrowserClient）。描画のたびに別のものを渡すと購読し直すので、useMemo などで固定して渡す。
 */
export function LiveProjects(props: { supabase: SupabaseClient; organizationId: string; userId: string; displayName: string }) {
  const { supabase, organizationId, userId, displayName } = props;
  const { rows, status, error, refetch } = useRealtimeTable<ProjectRow>({
    client: supabase,
    table: 'projects',
    filter: eqFilter('organization_id', organizationId),
    fetchRows: async (signal) => {
      const { data, error } = await supabase
        .from('projects')
        .select('id, organization_id, name, status, created_at')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(200)
        .abortSignal(signal);
      if (error) throw error;
      return data as ProjectRow[];
    },
    sort: (a, b) => b.created_at.localeCompare(a.created_at),
  });
  const viewers = useRoomPresence({ client: supabase, room: `org:${organizationId}:projects`, key: userId, meta: { name: displayName } });

  return (
    <section>
      <p>
        {status === 'live' ? '同期中' : status === 'reconnecting' ? '再接続中…' : status}
        {error && <button onClick={refetch}>再読み込み</button>}
      </p>
      <p>閲覧中: {viewers.map((v) => v.metas[0]?.name ?? v.key).join('、')}</p>
      <ul>
        {rows.map((p) => (
          <li key={p.id}>
            {p.name}（{p.status}）
          </li>
        ))}
      </ul>
    </section>
  );
}
