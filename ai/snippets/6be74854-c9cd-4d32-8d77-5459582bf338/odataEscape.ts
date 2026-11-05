/**
 * Microsoft Graph OData $filter 用の文字列リテラルエスケープ。
 * 単一引用符は OData 仕様どおり '' にエスケープする。
 */
export function escapeODataString(value: string): string {
  return value.replace(/'/g, "''");
}

export function oDataEquals(field: string, value: string): string {
  return `${field} eq '${escapeODataString(value)}'`;
}

/** GET /users?$filter=... でメール・UPN 一致検索 */
export function buildFindUserByEmailFilter(email: string): string {
  const escaped = escapeODataString(email);
  return `mail eq '${escaped}' or userPrincipalName eq '${escaped}'`;
}
