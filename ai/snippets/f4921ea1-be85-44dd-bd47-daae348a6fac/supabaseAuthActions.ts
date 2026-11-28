'use server';
/**
 * Supabase Auth の Server Actions（Next.js App Router）。メール＋パスワード、マジックリンク（メールの OTP）、
 * OAuth の開始、サインアウト。戻り先（next）は safeNextPath で同一オリジンのパスに限定する。
 * - 'use server' のファイルなので、export できるのは async 関数だけ（補助関数は supabaseClients.ts に置く）。
 * - redirect() は例外で遷移を伝えるので、try / catch の中で呼ばない。
 * - 失敗時のメッセージは「メールアドレスまたはパスワードが違います」のようにまとめ、アカウントの有無を漏らさない。
 *   マジックリンクも登録の有無に関わらず同じ文言を返す（shouldCreateUser: false で新規登録はさせない）。
 * - 総当たり対策は Supabase Auth のレート制限（ダッシュボードの Rate Limits）と CAPTCHA（captchaToken）で行う。
 * - メールのリンク・OAuth の戻り先は NEXT_PUBLIC_SITE_URL + /auth/callback。Supabase の「Redirect URLs」に登録する。
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getSiteOrigin, safeNextPath } from './supabaseClients';
import { createSupabaseServerClient } from './supabaseServer';

/** useActionState で受け取る結果の形。 */
export type AuthActionState = { status: 'idle' | 'error' | 'sent'; message?: string; fieldErrors?: Record<string, string[]> };

const Email = z.string().trim().toLowerCase().pipe(z.email('メールアドレスの形式が正しくありません'));
const PasswordSignIn = z.object({ email: Email, password: z.string().min(8, 'パスワードは 8 文字以上です').max(128) });
/** 使う OAuth プロバイダーだけを許可する（ダッシュボードで有効にしたもの）。 */
const OAuthProvider = z.enum(['google', 'github', 'azure']);

const callbackUrl = (next: string) => `${getSiteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`;
const fieldErrors = (e: z.ZodError) => z.flattenError(e).fieldErrors as Record<string, string[]>;

export async function signInWithPassword(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = PasswordSignIn.safeParse({ email: formData.get('email'), password: formData.get('password') });
  if (!parsed.success) return { status: 'error', message: '入力を確認してください', fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === 'email_not_confirmed') return { status: 'error', message: 'メールアドレスの確認が済んでいません。届いたメールのリンクを開いてください' };
    if (error.status === 429) return { status: 'error', message: '試行が多すぎます。しばらくしてからお試しください' };
    return { status: 'error', message: 'メールアドレスまたはパスワードが違います' };
  }
  revalidatePath('/', 'layout');
  redirect(safeNextPath(formData.get('next'), '/'));
}

export async function signInWithMagicLink(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({ email: Email }).safeParse({ email: formData.get('email') });
  if (!parsed.success) return { status: 'error', message: '入力を確認してください', fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: false, emailRedirectTo: callbackUrl(safeNextPath(formData.get('next'), '/')) },
  });
  if (error?.status === 429) return { status: 'error', message: '送信が多すぎます。しばらくしてからお試しください' };
  // 未登録（otp_disabled / user_not_found など）でも同じ応答にする
  if (error && error.status !== 400 && error.status !== 422) {
    console.error('[auth] マジックリンクの送信に失敗しました', { code: error.code, status: error.status });
    return { status: 'error', message: 'メールを送信できませんでした。時間をおいてお試しください' };
  }
  return { status: 'sent', message: '登録されているメールアドレスであれば、ログイン用のリンクを送信しました' };
}

/** OAuth の開始。フォームの hidden の provider / next を受け取り、プロバイダーの認可画面へ遷移する。 */
export async function signInWithOAuth(formData: FormData): Promise<void> {
  const provider = OAuthProvider.parse(formData.get('provider'));
  const supabase = await createSupabaseServerClient();
  // PKCE の code_verifier は Cookie に保存され、/auth/callback の exchangeCodeForSession で使われる
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: callbackUrl(safeNextPath(formData.get('next'), '/')) },
  });
  if (error || !data.url) redirect('/login?error=oauth');
  redirect(data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  // scope: 'local' はこの端末だけ。全端末からログアウトさせるなら 'global'
  await supabase.auth.signOut({ scope: 'local' });
  revalidatePath('/', 'layout');
  redirect('/login');
}
