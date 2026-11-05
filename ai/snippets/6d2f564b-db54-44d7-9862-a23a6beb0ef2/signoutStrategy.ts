export type AuthTypeValue = 'saml' | 'email' | 'msal';

export type SignoutBranch = 'email' | 'saml' | 'msal' | 'fallback';

export type SignoutBranchInput = {
  authTypeFromUser: AuthTypeValue | null;
  userAuthType: AuthTypeValue | null;
  wasRopcArtifacts: boolean;
  msalAccountsCount: number;
};

function isEmailSignout(input: SignoutBranchInput): boolean {
  return (
    input.authTypeFromUser === 'email' ||
    input.userAuthType === 'email' ||
    input.wasRopcArtifacts
  );
}

function isSamlSignout(input: SignoutBranchInput): boolean {
  return input.authTypeFromUser === 'saml' || input.userAuthType === 'saml';
}

/** サインアウト処理の分岐を決定する（HttpOnly sid / Email / MSAL の混在を考慮） */
export function resolveSignoutBranch(input: SignoutBranchInput): SignoutBranch {
  if (isEmailSignout(input)) {
    return 'email';
  }
  if (isSamlSignout(input)) {
    return 'saml';
  }
  if (input.authTypeFromUser === 'msal' || input.msalAccountsCount > 0) {
    return 'msal';
  }
  return 'fallback';
}

/** サーバー側 sessionStore と HttpOnly Cookie を消す API が必要か */
export function signoutBranchNeedsServerSignout(_branch: SignoutBranch): boolean {
  return true;
}

/** sessionStorage / localStorage の全消去と MSAL キャッシュクリアが必要か */
export function signoutBranchNeedsFullClientClear(branch: SignoutBranch): boolean {
  return branch === 'email' || branch === 'saml' || branch === 'fallback';
}
