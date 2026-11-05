/**
 * 任意の外部 URL への fetch（スクレイピング等）向け SSRF 対策。
 * Azure OpenAI など設定固定ホストへの呼び出しは {@link ./azureOpenAiUrl} を使う。
 */

import { lookup as defaultDnsLookup } from 'dns/promises';
import net from 'net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.google',
]);

export type DnsLookupFn = (
  hostname: string,
  options: { all: true; verbatim?: boolean },
) => Promise<Array<{ address: string; family: number }>>;

function stripIpv6Brackets(hostname: string): string {
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    return hostname.slice(1, -1);
  }
  return hostname;
}

function parseDecimalOrHexUint(token: string): number | null {
  const t = token.trim().toLowerCase();
  if (!t) return null;
  // 先頭ゼロ付き十進は曖昧（八進解釈の余地）のため拒否
  if (/^0\d+$/.test(t)) return null;
  if (/^0x[0-9a-f]+$/.test(t)) {
    const n = Number.parseInt(t.slice(2), 16);
    return Number.isFinite(n) ? n : null;
  }
  if (!/^\d+$/.test(t)) return null;
  const n = Number.parseInt(t, 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * ドット区切り・dword・省略形・十六進など、難読化された IPv4 リテラルを 4 オクテットへ正規化する。
 * IP リテラルに見えてパース不能なら null（呼び出し側で拒否）。
 * ホスト名（非 IP）なら undefined。
 */
export function tryParseIpv4Literal(hostname: string): number[] | null | undefined {
  const host = stripIpv6Brackets(hostname).toLowerCase().replace(/\.$/, '');
  if (!host || host.includes(':')) return undefined;

  // 単一 dword / hex dword（例: 2130706433, 0x7f000001）
  if (/^(0x[0-9a-f]+|\d+)$/.test(host)) {
    const n = parseDecimalOrHexUint(host);
    if (n == null || n < 0 || n > 0xffffffff) return null;
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  }

  if (!host.includes('.')) return undefined;

  const parts = host.split('.');
  if (parts.length < 2 || parts.length > 4) {
    // 見た目が数値ドットなら拒否、それ以外はホスト名
    if (parts.every((p) => /^(0x[0-9a-f]+|\d+)$/i.test(p))) return null;
    return undefined;
  }

  if (!parts.every((p) => /^(0x[0-9a-f]+|\d+)$/i.test(p))) {
    return undefined;
  }

  const nums = parts.map(parseDecimalOrHexUint);
  if (nums.some((n) => n == null)) return null;
  const values = nums as number[];

  // a.b.c.d
  if (values.length === 4) {
    if (values.some((n) => n < 0 || n > 255)) return null;
    return values;
  }
  // a.b.c → a.b.(c>>8).(c&255) は使わず、末尾を 16bit として展開（従来の inet_aton）
  if (values.length === 3) {
    const [a, b, c] = values;
    if (a > 255 || b > 255 || c > 0xffff) return null;
    return [a, b, (c >>> 8) & 255, c & 255];
  }
  // a.b → a.(b>>16).((b>>8)&255).(b&255)
  if (values.length === 2) {
    const [a, b] = values;
    if (a > 255 || b > 0xffffff) return null;
    return [a, (b >>> 16) & 255, (b >>> 8) & 255, b & 255];
  }

  return null;
}

function octetsBlocked(parts: number[]): boolean {
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true; // 192.0.0.0/24, TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // ベンチマーク用
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // マルチキャスト・予約・ブロードキャスト
  return false;
}

/** ループバック・リンクローカル・プライベート・クラウドメタデータ帯（ドット十進） */
export function isBlockedIpv4(hostname: string): boolean {
  const parsed = tryParseIpv4Literal(hostname);
  if (!parsed) return false;
  return octetsBlocked(parsed);
}

/**
 * IPv4 / IPv6 リテラル（解決済みアドレス含む）がプライベート等なら true。
 */
export function isBlockedIpAddress(address: string): boolean {
  const addr = stripIpv6Brackets(address).toLowerCase();
  if (!addr) return true;

  if (net.isIPv4(addr)) {
    return octetsBlocked(addr.split('.').map((p) => Number(p)));
  }

  const ipv4Lit = tryParseIpv4Literal(addr);
  if (ipv4Lit) {
    return octetsBlocked(ipv4Lit);
  }

  if (net.isIPv6(addr) || addr.includes(':')) {
    return isBlockedIpv6(addr);
  }

  return false;
}

function isBlockedIpv6(addr: string): boolean {
  const normalized = addr.toLowerCase();
  if (normalized === '::1') return true;

  // IPv4-mapped / IPv4-compatible
  const mapped = normalized.match(/^(?:(?:::ffff:)|(?:::))(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mapped) {
    return isBlockedIpv4(mapped[1]);
  }
  const mappedHex = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (mappedHex) {
    const hi = Number.parseInt(mappedHex[1], 16);
    const lo = Number.parseInt(mappedHex[2], 16);
    const octets = [(hi >>> 8) & 255, hi & 255, (lo >>> 8) & 255, lo & 255];
    return octetsBlocked(octets);
  }

  // 簡易: リンクローカル fe80::/10、ユニークローカル fc00::/7、未指定 ::
  if (normalized === '::' || normalized === '0:0:0:0:0:0:0:0') return true;
  if (/^fe[89ab][0-9a-f]:/i.test(normalized) || normalized.startsWith('fe80:')) return true;
  if (/^f[cd][0-9a-f]{2}:/i.test(normalized)) return true;
  if (/^ff[0-9a-f]{2}:/i.test(normalized)) return true; // マルチキャスト

  // IPv4 を埋め込む形式（NAT64 64:ff9b::/96、IPv4 互換 ::/96、6to4 2002::/16）は埋め込まれた IPv4 を検査する
  const embeddedHex =
    normalized.match(/^(?:64:ff9b::|::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i) ??
    normalized.match(/^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4})(?::|$)/i);
  if (embeddedHex) {
    const hi = Number.parseInt(embeddedHex[1], 16);
    const lo = Number.parseInt(embeddedHex[2], 16);
    return octetsBlocked([(hi >>> 8) & 255, hi & 255, (lo >>> 8) & 255, lo & 255]);
  }

  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const host = stripIpv6Brackets(hostname).toLowerCase().replace(/\.$/, '');
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (host === '::1') return true;

  const ipv4 = tryParseIpv4Literal(host);
  if (ipv4 === null) {
    // 曖昧・不正な IP リテラル風は拒否
    return true;
  }
  if (ipv4) {
    return octetsBlocked(ipv4);
  }

  if (host.includes(':') && isBlockedIpv6(host)) {
    return true;
  }

  return false;
}

export type OutboundUrlSafetyResult =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

/**
 * スクレイピング等で許可する URL か判定する（ホスト文字列レベル）。
 * - https のみ（本番想定）。開発用に http の公開ホストは許可するがプライベート帯は拒否。
 * - userinfo 付き URL は拒否
 * - 難読化 IPv4 / IPv4-mapped IPv6 を拒否
 * - DNS 解決後の検査は {@link assessOutboundUrlResolved} を使う
 */
export function assessOutboundUrl(raw: string): OutboundUrlSafetyResult {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { ok: false, reason: 'URL が空です' };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'URL の形式が無効です' };
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, reason: 'http/https 以外のスキームは許可されません' };
  }

  if (url.username || url.password) {
    return { ok: false, reason: '認証情報付き URL は許可されません' };
  }

  if (isBlockedHostname(url.hostname)) {
    return { ok: false, reason: 'プライベートまたは予約ホストへのアクセスは許可されません' };
  }

  return { ok: true, url };
}

export function assertSafeOutboundUrl(raw: string): URL {
  const result = assessOutboundUrl(raw);
  if (!result.ok) {
    throw new Error(`Unsafe outbound URL: ${result.reason}`);
  }
  return result.url;
}

export function isSafeOutboundUrl(raw: string): boolean {
  return assessOutboundUrl(raw).ok;
}

export type OutboundUrlResolvedResult =
  | { ok: true; url: URL; addresses: string[] }
  | { ok: false; reason: string };

/**
 * ホスト名を DNS 解決し、解決先 IP がプライベート等でないことを確認する。
 * リテラル IP の場合は追加 lookup せず文字列検査のみ。
 * 成功時は接続ピン留め用の addresses を返す。
 */
export async function assessOutboundUrlResolved(
  raw: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup as DnsLookupFn,
): Promise<OutboundUrlResolvedResult> {
  const base = assessOutboundUrl(raw);
  if (!base.ok) return base;

  const host = stripIpv6Brackets(base.url.hostname).toLowerCase().replace(/\.$/, '');

  const asLiteral = tryParseIpv4Literal(host);
  if (net.isIP(host) || asLiteral) {
    if (isBlockedIpAddress(host) || (asLiteral && octetsBlocked(asLiteral))) {
      return { ok: false, reason: 'プライベートまたは予約ホストへのアクセスは許可されません' };
    }
    const address = asLiteral ? asLiteral.join('.') : host;
    return { ok: true, url: base.url, addresses: [address] };
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dnsLookup(host, { all: true, verbatim: true });
  } catch {
    return { ok: false, reason: 'ホスト名を解決できません' };
  }

  if (!records.length) {
    return { ok: false, reason: 'ホスト名を解決できません' };
  }

  const addresses: string[] = [];
  for (const rec of records) {
    if (isBlockedIpAddress(rec.address)) {
      return { ok: false, reason: '解決先がプライベートまたは予約アドレスです' };
    }
    addresses.push(rec.address);
  }

  return { ok: true, url: base.url, addresses };
}

export async function assertSafeOutboundUrlResolved(
  raw: string,
  dnsLookup?: DnsLookupFn,
): Promise<{ url: URL; addresses: string[] }> {
  const result = await assessOutboundUrlResolved(raw, dnsLookup);
  if (!result.ok) {
    throw new Error(`Unsafe outbound URL: ${result.reason}`);
  }
  return { url: result.url, addresses: result.addresses };
}
