/**
 * multer(busboy) は multipart/form-data のファイル名を latin1 として解釈するため、
 * UTF-8 の日本語ファイル名はバイト化け（mojibake）する。
 * この関数は latin1 として符号化し直して UTF-8 で再デコードし、元の文字列を復元する。
 *
 * 安全策:
 * - latin1 範囲外（> U+00FF）の文字を含む場合は、既に正しくデコード済みとみなしてそのまま返す。
 * - 再デコード結果に置換文字（U+FFFD）が含まれる場合は、UTF-8 として不正なため元の値を返す
 *   （例: "café.csv" のような正当な latin1 名を壊さない）。
 */
export function decodeMultipartFilename(name: string): string {
  if (typeof name !== 'string' || name.length === 0) {
    return '';
  }

  // 既に latin1 範囲外の文字を含む → UTF-8 デコード済みとみなす
  if (/[^\u0000-\u00ff]/.test(name)) {
    return name;
  }

  const decoded = Buffer.from(name, 'latin1').toString('utf8');

  // UTF-8 として不正なら（置換文字が出たら）元の値を維持する
  if (decoded.includes('\uFFFD')) {
    return name;
  }

  return decoded;
}
