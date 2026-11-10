/** バイナリ形式のサンプルと取込処理で使う、長さ付きのデコード・ビュー。 */
export function bytesFromHex(hex: string, maxBytes = 4_194_304): Uint8Array<ArrayBuffer> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid byte limit');
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || hex.length / 2 > maxBytes || /[^0-9a-f]/i.test(hex)) {
    throw new SyntaxError('Invalid hex input');
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** 標準Base64をデコードする。必要なパディングは省略できる。 */
export function bytesFromBase64(value: string, maxBytes = 4_194_304): Uint8Array<ArrayBuffer> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid byte limit');
  if (typeof value !== 'string' || value.length > Math.ceil(maxBytes / 3) * 4 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new SyntaxError('Invalid Base64 input');
  let decoded: string;
  try { decoded = atob(value); }
  catch { throw new SyntaxError('Invalid Base64 input'); }
  const encoded = btoa(decoded);
  if (decoded.length > maxBytes || (value !== encoded && value !== encoded.replace(/=+$/, ''))) {
    throw new SyntaxError('Invalid Base64 input');
  }
  return Uint8Array.from(decoded, (char) => char.charCodeAt(0));
}

export function asciiAt(bytes: Uint8Array, start: number, length: number): string {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(length) || start < 0 || length < 0 || start + length > bytes.length) {
    throw new RangeError('ASCII field exceeds input');
  }
  let text = '';
  for (const byte of bytes.subarray(start, start + length)) {
    if (byte > 0x7f) throw new SyntaxError('Invalid ASCII field');
    text += String.fromCharCode(byte);
  }
  return text;
}
