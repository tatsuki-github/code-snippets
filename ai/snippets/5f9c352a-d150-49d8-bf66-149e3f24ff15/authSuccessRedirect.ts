function normalizeFrontendOrigin(frontendOrigin: string): string {
  const trimmed = frontendOrigin.trim().replace(/\/+$/, '');
  return trimmed || 'http://localhost:5173';
}

export function buildSamlSuccessRedirectUrl(params: {
  savedReturnTo: string | null;
  frontendOrigin: string;
}): string {
  const base = normalizeFrontendOrigin(params.frontendOrigin);
  const url = params.savedReturnTo?.trim()
    ? new URL(params.savedReturnTo.trim())
    : new URL('/', `${base}/`);
  url.searchParams.delete('sid');
  url.searchParams.set('saml_auth', 'success');
  return url.href;
}

export function buildOAuthSuccessRedirectUrl(params: {
  frontendOrigin: string;
  savedReturnTo?: string | null;
}): string {
  const base = normalizeFrontendOrigin(params.frontendOrigin);
  const saved = params.savedReturnTo?.trim();
  const url = saved
    ? saved.startsWith('/')
      ? new URL(saved, `${base}/`)
      : new URL(saved)
    : new URL('/', `${base}/`);
  url.searchParams.delete('sid');
  url.searchParams.set('oauth_auth', 'success');
  return url.href;
}
