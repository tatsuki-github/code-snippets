/**
 * 使用例: app/login/page.tsx（クライアント コンポーネントのフォーム）と app/auth/callback/route.ts。
 *   app/auth/callback/route.ts:  export { GET } from '@/lib/supabase/authCallbackRoute';
 *   src/lib/supabase/actions.ts: supabaseAuthActions.ts（先頭の 'use server' を残す）
 * Supabase ダッシュボード: Authentication → URL Configuration の Site URL と Redirect URLs に
 *   https://app.example.com/auth/callback（開発は http://localhost:3000/auth/callback）を登録する。
 * メールテンプレートを token_hash 方式にする場合（別のブラウザーで開いても通る）:
 *   <a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email&next=/dashboard">ログイン</a>
 */
'use client';
import { useActionState } from 'react';
import { signInWithMagicLink, signInWithOAuth, signInWithPassword, signOut, type AuthActionState } from './supabaseAuthActions';

const initial: AuthActionState = { status: 'idle' };

export default function LoginPage({ next = '/dashboard' }: { next?: string }) {
  const [state, passwordAction, pending] = useActionState(signInWithPassword, initial);
  const [linkState, magicLinkAction, sending] = useActionState(signInWithMagicLink, initial);

  return (
    <main>
      <form action={passwordAction}>
        <input type="hidden" name="next" value={next} />
        <label>
          メールアドレス
          <input name="email" type="email" autoComplete="email" required />
        </label>
        {state.fieldErrors?.email && <p role="alert">{state.fieldErrors.email[0]}</p>}
        <label>
          パスワード
          <input name="password" type="password" autoComplete="current-password" required minLength={8} />
        </label>
        <button disabled={pending}>ログイン</button>
        {state.status === 'error' && <p role="alert">{state.message}</p>}
      </form>

      <form action={magicLinkAction}>
        <input type="hidden" name="next" value={next} />
        <input name="email" type="email" autoComplete="email" required />
        <button disabled={sending}>ログイン用のリンクを送る</button>
        {linkState.message && <p role="status">{linkState.message}</p>}
      </form>

      <form action={signInWithOAuth}>
        <input type="hidden" name="next" value={next} />
        <button name="provider" value="google">Google でログイン</button>
        <button name="provider" value="github">GitHub でログイン</button>
      </form>

      <form action={signOut}>
        <button>ログアウト</button>
      </form>
    </main>
  );
}
