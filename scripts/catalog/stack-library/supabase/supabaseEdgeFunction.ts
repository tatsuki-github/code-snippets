/**
 * Supabase Edge Functions（Deno）の handler。利用者のアクセストークンで Supabase に問い合わせ、RLS を効かせたまま操作する。
 * - Deno のグローバル（Deno.env / Deno.serve）を使わず、設定は createHandler の引数で受け取る（index.ts で渡す。使用例を参照）。
 *   Node.js の vitest でもそのまま試せる。import 指定子は '@supabase/supabase-js' / 'zod' のままにし、deno.json の imports で
 *   npm: に対応付ける。
 * - CORS: 許可したオリジンだけに Access-Control-Allow-Origin を返す（* にしない）。プリフライト（OPTIONS）に 204。
 * - 認証: Authorization: Bearer <利用者の JWT> を auth.getUser(token) で Auth サーバーに確かめる。secret / service_role キーは
 *   使わない（使うと RLS を素通りする）。
 * - 例として projects の一覧（GET ?organization_id=）と作成（POST）を実装。所属していないテナントの行は RLS で見えず、
 *   書き込みは RLS の with check で 403 になる（RLS のポリシーは別途用意する）。
 * - エラーは { error: { code, message } } の JSON。DB のエラー詳細は返さず、ログ（console.error）に残す。
 */
import { createClient, type PostgrestError } from '@supabase/supabase-js';
import { z } from 'zod';

/** supabase gen types typescript の出力のうち、この関数が使う部分（実際は生成した型を import する）。 */
export type EdgeDatabase = {
  public: {
    Tables: {
      projects: {
        Row: { id: string; organization_id: string; name: string; created_by: string | null; created_at: string };
        Insert: { id?: string; organization_id: string; name: string; created_by?: string | null; created_at?: string };
        Update: { id?: string; organization_id?: string; name?: string; created_by?: string | null; created_at?: string };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export interface EdgeHandlerConfig {
  /** Edge Functions では SUPABASE_URL が自動で入る。 */
  supabaseUrl: string;
  /** publishable キー（旧 anon キー。SUPABASE_ANON_KEY が自動で入る）。secret キーは渡さない。 */
  supabaseKey: string;
  /** 許可するオリジン（例: ['https://app.example.com', 'http://localhost:3000']）。 */
  allowedOrigins: string[];
  /** 要求本文の上限（バイト、既定 16KB）。 */
  maxBodyBytes?: number;
  /** テスト・計測用。 */
  fetch?: typeof fetch;
}

/** Supabase のクライアントが送るヘッダー（@supabase/supabase-js/cors の corsHeaders と同じもの）。 */
const ALLOW_HEADERS = 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage';

const CreateProject = z.object({
  organization_id: z.uuid('organization_id の形式が不正です'),
  name: z.string().trim().min(1, '名前を入力してください').max(120),
});
const ListQuery = z.object({
  organization_id: z.uuid('organization_id の形式が不正です'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** PostgREST / Postgres のエラーを HTTP に対応付ける（詳細は返さない）。 */
function fromPostgrest(e: PostgrestError): HttpError {
  if (e.code === '42501') return new HttpError(403, 'forbidden', 'この操作は許可されていません');
  if (e.code === '23505') return new HttpError(409, 'conflict', 'すでに登録されています');
  if (e.code === '23503' || e.code === '23514' || e.code === '22P02') return new HttpError(400, 'invalid_input', '入力の値が不正です');
  if (e.code === 'PGRST301' || e.code === 'PGRST303') return new HttpError(401, 'unauthorized', 'ログインし直してください');
  console.error('[edge] データベースのエラー', { code: e.code, message: e.message });
  return new HttpError(500, 'internal', 'サーバーでエラーが発生しました');
}

export function createHandler(config: EdgeHandlerConfig): (req: Request) => Promise<Response> {
  if (!/^https?:\/\//.test(config.supabaseUrl)) throw new Error('supabaseUrl を指定してください');
  if (!config.supabaseKey) throw new Error('supabaseKey（publishable / anon キー）を指定してください');
  if (config.supabaseKey.startsWith('sb_secret_')) throw new Error('Edge Function の利用者向けの処理に secret キーを使わない');
  const allowed = new Set(config.allowedOrigins.map((o) => new URL(o).origin));
  const maxBodyBytes = config.maxBodyBytes ?? 16 * 1024;

  const corsHeaders = (origin: string | null): Record<string, string> => ({
    ...(origin && allowed.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Headers': ALLOW_HEADERS,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  });
  const json = (origin: string | null, status: number, body: unknown, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders(origin), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
    });

  return async function handler(req: Request): Promise<Response> {
    const origin = req.headers.get('Origin');
    if (req.method === 'OPTIONS') {
      if (origin && !allowed.has(origin)) return new Response(null, { status: 403, headers: { Vary: 'Origin' } });
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    try {
      if (origin && !allowed.has(origin)) throw new HttpError(403, 'origin_not_allowed', '許可されていないオリジンです');
      if (req.method !== 'GET' && req.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'GET または POST で呼んでください');

      const authorization = req.headers.get('Authorization') ?? '';
      const token = /^Bearer\s+(\S+)$/i.exec(authorization)?.[1];
      if (!token) throw new HttpError(401, 'unauthorized', 'Authorization ヘッダーがありません');

      // 利用者の JWT を付けたクライアント。以降の DB 操作は「その利用者」として RLS が評価される
      const supabase = createClient<EdgeDatabase>(config.supabaseUrl, config.supabaseKey, {
        global: { headers: { Authorization: `Bearer ${token}` }, ...(config.fetch ? { fetch: config.fetch } : {}) },
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { data: auth, error: authError } = await supabase.auth.getUser(token);
      if (authError || !auth.user) throw new HttpError(401, 'unauthorized', 'ログインし直してください');
      const user = auth.user;

      if (req.method === 'GET') {
        const q = ListQuery.safeParse(Object.fromEntries(new URL(req.url).searchParams));
        if (!q.success) throw new HttpError(400, 'invalid_input', '入力を確認してください', z.flattenError(q.error).fieldErrors);
        const { data, error } = await supabase
          .from('projects')
          .select('id, organization_id, name, created_at')
          .eq('organization_id', q.data.organization_id)
          .order('created_at', { ascending: false })
          .limit(q.data.limit);
        if (error) throw fromPostgrest(error);
        return json(origin, 200, { items: data });
      }

      if (!(req.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json')) {
        throw new HttpError(415, 'unsupported_media_type', 'Content-Type: application/json で送ってください');
      }
      const declared = Number(req.headers.get('Content-Length') ?? '0');
      if (declared > maxBodyBytes) throw new HttpError(413, 'payload_too_large', '本文が大きすぎます');
      const text = await req.text();
      if (new TextEncoder().encode(text).byteLength > maxBodyBytes) throw new HttpError(413, 'payload_too_large', '本文が大きすぎます');
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        throw new HttpError(400, 'invalid_json', 'JSON として読めません');
      }
      const input = CreateProject.safeParse(body);
      if (!input.success) throw new HttpError(400, 'invalid_input', '入力を確認してください', z.flattenError(input.error).fieldErrors);

      const { data, error } = await supabase
        .from('projects')
        // created_by はトークンから決める（本文の値を信用しない）。RLS の with check でも auth.uid() と照合する
        .insert({ organization_id: input.data.organization_id, name: input.data.name, created_by: user.id })
        .select('id, organization_id, name, created_at')
        .single();
      if (error) throw fromPostgrest(error);
      return json(origin, 201, data);
    } catch (e) {
      if (e instanceof HttpError) {
        return json(origin, e.status, { error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } }, e.status === 401 ? { 'WWW-Authenticate': 'Bearer' } : {});
      }
      console.error('[edge] 想定外のエラー', e instanceof Error ? e.message : e);
      return json(origin, 500, { error: { code: 'internal', message: 'サーバーでエラーが発生しました' } });
    }
  };
}
