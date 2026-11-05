/** クライアントへ返してはいけない認証系 JSON キー（HttpOnly Cookie で渡す sid を含む） */
export const FORBIDDEN_PUBLIC_AUTH_RESPONSE_KEYS = ['token', 'accessToken', 'sid'] as const;

export type ForbiddenPublicAuthKey = (typeof FORBIDDEN_PUBLIC_AUTH_RESPONSE_KEYS)[number];

export function findForbiddenPublicAuthKeys(
  body: Record<string, unknown>,
): ForbiddenPublicAuthKey[] {
  return FORBIDDEN_PUBLIC_AUTH_RESPONSE_KEYS.filter(
    (key) => Object.prototype.hasOwnProperty.call(body, key) && body[key] != null,
  );
}

export type EmailLoginAccountPublic = {
  homeAccountId?: string;
  localAccountId?: string;
  username: string;
  name?: string;
  tenantId?: string;
  environment?: string;
};

export type EmailLoginUserPublic = {
  id: string;
  username: string;
  email: string;
  authType: 'email';
};

export type EmailLoginSuccessBody = {
  success: true;
  account: EmailLoginAccountPublic;
  user: EmailLoginUserPublic;
  bindToken?: string;
};

export function buildEmailLoginSuccessBody(params: {
  account: EmailLoginAccountPublic;
  user: EmailLoginUserPublic;
  bindToken?: string;
}): EmailLoginSuccessBody {
  return {
    success: true,
    account: params.account,
    user: params.user,
    ...(params.bindToken ? { bindToken: params.bindToken } : {}),
  };
}

export type SignupVerifyUserPublic = {
  id: string;
  username: string;
  email: string;
};

export type SignupVerifySuccessBody = {
  success: true;
  message: string;
  user: SignupVerifyUserPublic;
};

export function buildSignupVerifySuccessBody(params: {
  user: SignupVerifyUserPublic;
  message?: string;
}): SignupVerifySuccessBody {
  return {
    success: true,
    message: params.message ?? '登録が完了しました。',
    user: params.user,
  };
}
