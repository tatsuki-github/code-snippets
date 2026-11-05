interface StartSamlSigninOptions {
  forceSelectAccount?: boolean;
  /** Relative path or absolute URL; validated on the server. */
  returnTo?: string;
}

export function startSamlSignin(apiBase: string, options?: StartSamlSigninOptions) {
  const base = /^https?:\/\//i.test(apiBase) ? apiBase : `https://${apiBase}`;
  const returnTo = encodeURIComponent(
    options?.returnTo ?? window.location.href,
  );
  const forceSelectAccount = options?.forceSelectAccount ? '&selectAccount=1' : '';
  window.location.assign(`${base}/api/auth/saml/signin?returnTo=${returnTo}${forceSelectAccount}`);
}
