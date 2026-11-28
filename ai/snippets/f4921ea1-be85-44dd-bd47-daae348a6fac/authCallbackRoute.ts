/**
 * OAuth とメール（確認・マジックリンク・招待・パスワード再設定）のコールバックの Route Handler。
 * app/auth/callback/route.ts に置くか、`export { GET } from '@/lib/supabase/authCallbackRoute'` で再エクスポートする。
 * - ?code=…（PKCE。OAuth と、テンプレートが {{ .ConfirmationURL }} のメール）→ exchangeCodeForSession。
 *   code_verifier はログインを始めたブラウザーの Cookie にあるので、別のブラウザーで開くと失敗する。
 * - ?token_hash=…&type=…（メールテンプレートを {{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email
 *   にした場合）→ verifyOtp。別のブラウザーで開いても使える。
 * - ?next= は同一オリジンのパスだけを許す（https://evil.example や //evil.example に飛ばさない）。
 * - 失敗したら /login?error=… へ。エラーの詳細（error_description）は画面に出さずログに残す。
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSiteOrigin, safeNextPath } from './supabaseClients';
import { createSupabaseServerClient } from './supabaseServer';

const EmailOtpType = z.enum(['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']);

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const origin = getSiteOrigin();
  const type = EmailOtpType.safeParse(url.searchParams.get('type'));
  // パスワード再設定は、再設定の画面へ（next より優先）
  const next = type.success && type.data === 'recovery' ? '/account/reset-password' : safeNextPath(url.searchParams.get('next'), '/');
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, origin), 303);

  const providerError = url.searchParams.get('error');
  if (providerError) {
    console.warn('[auth] コールバックでエラー', { error: providerError, code: url.searchParams.get('error_code') });
    return fail('auth_callback');
  }

  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.warn('[auth] code の交換に失敗', { code: error.code, status: error.status });
      return fail('auth_callback');
    }
  } else if (tokenHash && type.success) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type.data });
    if (error) {
      console.warn('[auth] メールのトークンの確認に失敗', { code: error.code, status: error.status });
      return fail('link_expired');
    }
  } else {
    return fail('invalid_link');
  }
  // cookies() で書いたセッションの Cookie は、この応答に Next.js が付ける
  return NextResponse.redirect(new URL(next, origin), 303);
}
