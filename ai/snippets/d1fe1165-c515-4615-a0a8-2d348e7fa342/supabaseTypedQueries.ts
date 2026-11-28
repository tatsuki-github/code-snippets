/**
 * supabase gen types の Database 型を前提にした、型付きクエリの部品（@supabase/supabase-js 2）。
 * - SupabaseClient<Database> を使うと from('projects').select('id, name') の結果の型が列の指定から推論される。
 * - { data, error } を「成功なら値・失敗なら SupabaseQueryError を throw」に変換する（must / mustMaybe）。
 *   Postgres / PostgREST のエラーコードを not_found・conflict・forbidden などの種類と HTTP の状態コードに対応付ける。
 * - range によるページング（fetchPage）と件数（count: 'exact' | 'planned' | 'estimated'）。範囲外のページは空で返す。
 * - 例として projects の一覧・取得・作成・更新・RPC。テナント（organization_id）で必ず絞る（RLS と二重に守る）。
 * 注意: count: 'exact' は表全体を数えるので大きな表では遅い。件数の目安で足りる画面は 'estimated' にする。
 *   PostgREST の既定の最大行数（max-rows、既定 1000）を超える range は切り詰められる。
 */
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database, Enums, Tables, TablesInsert, TablesUpdate } from './database.types';

export type TypedSupabaseClient = SupabaseClient<Database>;

export type QueryErrorKind = 'not_found' | 'conflict' | 'forbidden' | 'unauthorized' | 'invalid_input' | 'unavailable' | 'unknown';

const KIND_STATUS: Record<QueryErrorKind, number> = {
  not_found: 404,
  conflict: 409,
  forbidden: 403,
  unauthorized: 401,
  invalid_input: 400,
  unavailable: 503,
  unknown: 500,
};

export function classifyPostgrestError(e: Pick<PostgrestError, 'code'>): QueryErrorKind {
  switch (e.code) {
    case 'PGRST116': // single() で 0 行（または複数行）
      return 'not_found';
    case '23505': // 一意制約
    case '40001': // 直列化失敗
      return 'conflict';
    case '42501': // RLS・権限
      return 'forbidden';
    case 'PGRST301':
    case 'PGRST302':
    case 'PGRST303': // JWT がない・期限切れ・不正
      return 'unauthorized';
    case '23502':
    case '23503':
    case '23514':
    case '22P02': // not null・外部キー・check・型の不一致
    case 'PGRST100':
    case 'PGRST204': // クエリの書式・存在しない列
      return 'invalid_input';
    case 'PGRST000':
    case 'PGRST001':
    case 'PGRST002':
    case '57014': // 接続できない・スキーマのキャッシュ未読込・statement_timeout
      return 'unavailable';
    default:
      return 'unknown';
  }
}

export class SupabaseQueryError extends Error {
  readonly kind: QueryErrorKind;
  readonly status: number;
  readonly code: string;
  readonly details: string | null;
  readonly hint: string | null;
  constructor(error: Pick<PostgrestError, 'code' | 'message'> & { details?: string | null; hint?: string | null }, context?: string) {
    super(context ? `${context}: ${error.message}` : error.message);
    this.name = 'SupabaseQueryError';
    this.code = error.code ?? '';
    this.kind = classifyPostgrestError(error);
    this.status = KIND_STATUS[this.kind];
    this.details = error.details ?? null;
    this.hint = error.hint ?? null;
  }
  /** API の応答に使う形（内部の message・details は含めない）。 */
  toJSON() {
    return { error: { code: this.kind, status: this.status } };
  }
}

type Res<T> = { data: T | null; error: PostgrestError | null };

/** 結果を値にする。エラーなら throw、data が null（single で 0 行など）なら not_found。 */
export async function must<T>(query: PromiseLike<Res<T>>, context?: string): Promise<T> {
  const { data, error } = await query;
  if (error) throw new SupabaseQueryError(error, context);
  if (data === null) throw new SupabaseQueryError({ code: 'PGRST116', message: '対象が見つかりません' }, context);
  return data;
}

/** maybeSingle() 用。0 行は null、エラーは throw。 */
export async function mustMaybe<T>(query: PromiseLike<Res<T>>, context?: string): Promise<T | null> {
  const { data, error } = await query;
  if (error) throw new SupabaseQueryError(error, context);
  return data;
}

export const PageParams = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PageParamsInput = z.input<typeof PageParams>;

/** 1 始まりのページ番号を range の [from, to]（両端を含む）にする。 */
export function pageRange(page: number, pageSize: number): [from: number, to: number] {
  const from = (page - 1) * pageSize;
  return [from, from + pageSize - 1];
}

export interface Page<T> {
  items: T[];
  /** count を指定しなかった・範囲外のときは null。 */
  total: number | null;
  page: number;
  pageSize: number;
  pageCount: number | null;
  hasNext: boolean;
}

/**
 * range で 1 ページ分を取る。build には from / to を受け取って range(from, to) まで付けたクエリを返す関数を渡す。
 * select に { count } を付ければ total が入る。count なしでも「pageSize + 1 件目があるか」で hasNext を決める。
 */
export async function fetchPage<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null; count?: number | null }>,
  params: PageParamsInput = {},
): Promise<Page<T>> {
  const { page, pageSize } = PageParams.parse(params);
  const [from, to] = pageRange(page, pageSize);
  // 1 件多く取り、次のページの有無を件数なしでも判定する
  const { data, error, count } = await build(from, to + 1);
  if (error) {
    // 範囲外（総件数より後ろのページ）。PostgREST は 416 / PGRST103 を返す
    if (error.code === 'PGRST103') return { items: [], total: null, page, pageSize, pageCount: null, hasNext: false };
    throw new SupabaseQueryError(error, 'ページの取得');
  }
  const rows = data ?? [];
  const total = typeof count === 'number' ? count : null;
  return {
    items: rows.slice(0, pageSize),
    total,
    page,
    pageSize,
    pageCount: total === null ? null : Math.max(1, Math.ceil(total / pageSize)),
    hasNext: rows.length > pageSize,
  };
}

/** ilike の % _ \ をエスケープする（利用者の入力を部分一致に使うとき）。 */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

// ---- 例: projects ----

export type Project = Tables<'projects'>;
export type ProjectStatus = Enums<'project_status'>;
const PROJECT_LIST_COLUMNS = 'id, name, status, created_at, updated_at' as const;

export const ListProjectsParams = PageParams.extend({
  status: z.enum(['active', 'archived']).optional(),
  search: z.string().trim().max(100).optional(),
  count: z.enum(['exact', 'planned', 'estimated']).default('exact'),
});

export async function listProjects(supabase: TypedSupabaseClient, organizationId: string, input: z.input<typeof ListProjectsParams> = {}) {
  const { status, search, count, ...paging } = ListProjectsParams.parse(input);
  return fetchPage((from, to) => {
    let q = supabase.from('projects').select(PROJECT_LIST_COLUMNS, { count }).eq('organization_id', organizationId);
    if (status) q = q.eq('status', status);
    if (search) q = q.ilike('name', `%${escapeLike(search)}%`);
    // 並びを一意にしないとページの境目で行が重複・欠落する
    return q.order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to);
  }, paging);
}

export function getProject(supabase: TypedSupabaseClient, organizationId: string, id: string): Promise<Project | null> {
  return mustMaybe(supabase.from('projects').select('*').eq('organization_id', organizationId).eq('id', id).maybeSingle(), '案件の取得');
}

export function createProject(supabase: TypedSupabaseClient, input: TablesInsert<'projects'>): Promise<Project> {
  return must(supabase.from('projects').insert(input).select('*').single(), '案件の作成');
}

/** 該当なし（他テナントの id・RLS で見えない行を含む）は not_found。 */
export async function updateProject(
  supabase: TypedSupabaseClient,
  organizationId: string,
  id: string,
  patch: Omit<TablesUpdate<'projects'>, 'id' | 'organization_id' | 'created_by' | 'created_at'>,
): Promise<Project> {
  const row = await mustMaybe(supabase.from('projects').update(patch).eq('organization_id', organizationId).eq('id', id).select('*').maybeSingle(), '案件の更新');
  if (!row) throw new SupabaseQueryError({ code: 'PGRST116', message: '対象が見つかりません' }, '案件の更新');
  return row;
}

export function countProjectsByStatus(supabase: TypedSupabaseClient, organizationId: string) {
  return must(supabase.rpc('project_counts_by_status', { org_id: organizationId }), '状態ごとの件数');
}
