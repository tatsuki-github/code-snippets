/**
 * Email ログイン成功後、チャット入口（`/`）へ遷移したときの認証状態復元方針。
 * HttpOnly sid Cookie のみのセッションは /api/auth/me で復元する。
 */

export type FetchUserInfoCallOptions = {
  forceRefresh?: boolean;
};

export type PostEmailLoginAuthRefreshInput = {
  refreshAuthAfterLogin: boolean;
};

/** Email ログイン直後は sidFromUrl と同様、専用の /me 取得を優先する */
export function shouldRunDedicatedPostEmailLoginAuthRefresh(
  input: PostEmailLoginAuthRefreshInput,
): boolean {
  return input.refreshAuthAfterLogin;
}

export type FetchUserInfoConcurrentGuardInput = {
  isFetching: boolean;
  forceRefresh: boolean;
};

/**
 * 進行中の /me があるとき fetchUserInfo をスキップするか。
 * Email ログイン直後は Cookie セッション確立後の /me を必ず試行する。
 */
export function shouldSkipFetchUserInfoWhenConcurrent(
  input: FetchUserInfoConcurrentGuardInput,
): boolean {
  if (!input.isFetching) {
    return false;
  }
  return !input.forceRefresh;
}
