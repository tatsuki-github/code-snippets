import { isIPv4 } from 'node:net';

/**
 * レート制限キー用にクライアント IP 表記を正規化する。
 * IPv4-mapped IPv6（::ffff:a.b.c.d）を a.b.c.d に揃え、末尾 :port を IPv4 形式に限り除去する。
 */
export function canonicalizeClientIpForRateLimit(addr: string): string {
  const raw = String(addr).trim();
  if (raw === '') return 'unknown';

  const mappedWithPort = /^::ffff:([\d.]+):(\d+)$/i.exec(raw);
  if (mappedWithPort !== null && isIPv4(mappedWithPort[1])) {
    const p = Number(mappedWithPort[2]);
    if (Number.isFinite(p) && p >= 0 && p <= 65535) {
      return mappedWithPort[1];
    }
  }

  const mapped = /^::ffff:(.+)$/i.exec(raw);
  if (mapped !== null && isIPv4(mapped[1])) {
    return mapped[1];
  }

  const dottedPort = /^([\d.]+):(\d+)$/.exec(raw);
  if (dottedPort !== null && isIPv4(dottedPort[1])) {
    const p = Number(dottedPort[2]);
    if (Number.isFinite(p) && p >= 0 && p <= 65535) {
      return dottedPort[1];
    }
  }

  if (isIPv4(raw)) return raw;
  // IPv6 は大文字小文字を区別せず同一視する（表記ゆれでレート制限を回避されないようにする）
  return raw.includes(':') ? raw.toLowerCase() : raw;
}
