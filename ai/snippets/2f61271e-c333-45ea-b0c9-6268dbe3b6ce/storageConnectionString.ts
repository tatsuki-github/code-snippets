/**
 * Azure Storage 接続文字列からアカウント名・キーを取り出す（キー名の揺れに対応）。
 */
export function parseStorageConnectionString(
  connectionString: string
): { accountName: string | undefined; accountKey: string | undefined } {
  const segments = connectionString.split(';').filter(Boolean);
  const map: Record<string, string> = {};
  for (const s of segments) {
    const idx = s.indexOf('=');
    if (idx > -1) {
      const key = s.slice(0, idx).trim();
      const value = s.slice(idx + 1).trim();
      map[key] = value;
    }
  }
  const accountName =
    map['AccountName'] || map['accountName'] || map['ACCOUNTNAME'];
  const accountKey =
    map['AccountKey'] || map['accountKey'] || map['ACCOUNTKEY'];
  return { accountName, accountKey };
}
