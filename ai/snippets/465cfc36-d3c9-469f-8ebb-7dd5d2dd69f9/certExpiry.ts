/**
 * TLS 証明書の有効期限の監視（Let's Encrypt の自動更新が止まっていないかの確認など）。Node.js 標準の node:tls だけで動く。
 * - fetchCertificateInfo: ホストへ TLS で接続し、証明書の期限・発行者・SAN を読む。期限切れや自己署名でも読めるよう、検証に失敗しても接続は続け、authorized で結果を返す
 * - assessCertificateExpiry: 期限までの日数と、段階（ok・warning・critical・expired）を返す
 * - checkHosts: 複数のホストをまとめて調べる。接続できないホストは error に入れて、全体は止めない
 */
import { connect } from 'node:tls';

export class CertificateError extends Error {}
const fail = (m: string): never => { throw new CertificateError(m); };

export type CertificateInfo = { host: string; subject: string; issuer: string; notBefore: string; notAfter: string; san: string[]; authorized: boolean; authorizationError: string | null };
export type ExpiryLevel = 'ok' | 'warning' | 'critical' | 'expired';

const DAY = 86_400_000;

/** 期限までの日数（切り捨て）と段階。warningDays 以内なら warning、criticalDays 以内なら critical、過ぎていれば expired。 */
export function assessCertificateExpiry(notAfter: string | Date, now: Date = new Date(), o: { warningDays?: number; criticalDays?: number } = {}) {
  const warning = o.warningDays ?? 30, critical = o.criticalDays ?? 14;
  if (!(critical >= 0) || !(warning >= critical)) fail('criticalDays は 0 以上、warningDays は criticalDays 以上で指定してください');
  const end = new Date(notAfter).getTime();
  if (Number.isNaN(end)) fail(`期限の日時を読み取れません: ${String(notAfter)}`);
  const daysLeft = Math.floor((end - now.getTime()) / DAY);
  const level: ExpiryLevel = end <= now.getTime() ? 'expired' : daysLeft <= critical ? 'critical' : daysLeft <= warning ? 'warning' : 'ok';
  return { daysLeft, level, notAfter: new Date(end).toISOString() };
}

export async function fetchCertificateInfo(host: string, o: { port?: number; timeoutMs?: number; servername?: string; /** テストや内部 CA 向けに、接続先の IP を直接指定する。 */ address?: string } = {}): Promise<CertificateInfo> {
  if (!/^[A-Za-z0-9.-]+$/.test(host) || host.length > 253) fail('ホスト名の形式が不正です');
  const port = o.port ?? 443, timeoutMs = o.timeoutMs ?? 5000;
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !(timeoutMs > 0)) fail('ポートまたはタイムアウトが不正です');
  return new Promise((resolve, reject) => {
    const socket = connect({ host: o.address ?? host, port, servername: o.servername ?? host, rejectUnauthorized: false });
    const timer = setTimeout(() => { socket.destroy(); reject(new CertificateError(`${host}:${port} への接続が ${timeoutMs}ms でタイムアウトしました`)); }, timeoutMs);
    socket.once('error', (e) => { clearTimeout(timer); reject(new CertificateError(`${host}:${port} に接続できません: ${e.message}`)); });
    socket.once('secureConnect', () => {
      clearTimeout(timer);
      const cert = socket.getPeerCertificate();
      const san = (cert.subjectaltname ?? '').split(',').map((s) => s.trim().replace(/^(DNS|IP Address):/, '')).filter(Boolean);
      const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
      const name = (x: { CN?: string | string[]; O?: string | string[] } | undefined) => first(x?.CN) ?? first(x?.O) ?? '';
      const info: CertificateInfo = {
        host, subject: name(cert.subject), issuer: name(cert.issuer), notBefore: new Date(cert.valid_from).toISOString(), notAfter: new Date(cert.valid_to).toISOString(),
        san, authorized: socket.authorized, authorizationError: socket.authorized ? null : String(socket.authorizationError),
      };
      socket.end();
      resolve(info);
    });
  });
}

export type HostCheck = { host: string; ok: true; info: CertificateInfo; daysLeft: number; level: ExpiryLevel } | { host: string; ok: false; error: string };

/** 複数のホストの期限をまとめて確認する（concurrency 件ずつ並列）。接続できないホストは ok:false で返す。 */
export async function checkHosts(hosts: readonly string[], o: { port?: number; timeoutMs?: number; concurrency?: number; now?: Date; warningDays?: number; criticalDays?: number } = {}): Promise<HostCheck[]> {
  const limit = o.concurrency ?? 5;
  if (!Number.isInteger(limit) || limit < 1) fail('concurrency は 1 以上の整数で指定してください');
  const out: HostCheck[] = new Array(hosts.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, hosts.length) }, async () => {
    while (next < hosts.length) {
      const i = next++;
      const host = hosts[i]!;
      try {
        const info = await fetchCertificateInfo(host, o);
        out[i] = { host, ok: true, info, ...assessCertificateExpiry(info.notAfter, o.now, o) };
      } catch (e) { out[i] = { host, ok: false, error: e instanceof Error ? e.message : String(e) }; }
    }
  }));
  return out;
}
