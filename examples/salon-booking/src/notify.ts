import type { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { JobQueue } from './lib/jobQueue';
import { pushText } from './lib/lineBot';
import { escapeHtml, sendWithResend } from './lib/email';

export type NotifyDeps = {
  db: DatabaseSync;
  now: () => Date;
  line?: { token: string; f?: Parameters<typeof pushText>[3] extends { f?: infer F } | undefined ? F : never };
  mail?: { apiKey: string; from: string; fetchImpl?: Parameters<typeof sendWithResend>[1]['fetchImpl'] };
  maxAttempts?: number;
  batchSize?: number;
};
type Row = { id: number; kind: string; attempts: number; code: string; status: string; starts_at: string; price_yen: number; shop: string; menu: string; name: string; email: string | null; line_user_id: string | null };

const fmt = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const when = (iso: string) => fmt.format(new Date(iso)).replace(/(\d+)\/(\d+)/, '$1月$2日');
const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;

export function compose(r: Pick<Row, 'kind' | 'name' | 'starts_at' | 'shop' | 'menu' | 'price_yen' | 'code'>): { subject: string; text: string } {
  const head = { confirmation: 'ご予約を承りました', reminder: '明日のご予約のお知らせ', cancellation: 'ご予約をキャンセルしました' }[r.kind] ?? 'お知らせ';
  return { subject: `【${r.shop}】${head}`, text: `${r.name}様\n${head}。\n\n日時: ${when(r.starts_at)}\n店舗: ${r.shop}\nメニュー: ${r.menu}（${yen(r.price_yen)}・税込）\n予約番号: ${r.code}\n` };
}
/** LINE の X-Line-Retry-Key は UUID 形式。通知 ID から決まる値にして、再試行しても二重送信されないようにする。 */
const retryKey = (id: number) => {
  const h = createHash('sha256').update(`notification-${id}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/**
 * 送信予定時刻を過ぎた通知を送る（定期実行する）。DB に状態を持つので、再起動しても取りこぼさず、複数回呼んでも二重送信しない。
 * 失敗は指数バックオフで再試行し、maxAttempts を超えたら failed にして管理画面に出す。
 */
export async function runNotifications(d: NotifyDeps): Promise<{ sent: number; failed: number; skipped: number }> {
  const now = d.now();
  const iso = now.toISOString();
  // 送信中のまま止まった行（クラッシュ）を戻す
  d.db.prepare("UPDATE notifications SET status = 'pending' WHERE status = 'sending' AND claimed_at < ?").run(new Date(now.getTime() - 5 * 60_000).toISOString());
  const claimed = d.db.prepare(`UPDATE notifications SET status = 'sending', claimed_at = :now, attempts = attempts + 1
    WHERE id IN (SELECT id FROM notifications WHERE status = 'pending' AND send_at <= :now ORDER BY send_at LIMIT :n) RETURNING id`).all({ now: iso, n: d.batchSize ?? 50 }) as { id: number }[];
  if (!claimed.length) return { sent: 0, failed: 0, skipped: 0 };
  const rows = d.db.prepare(`SELECT n.id, n.kind, n.attempts, b.code, b.status, b.starts_at, b.price_yen, s.name AS shop, m.name AS menu, c.name, c.email, c.line_user_id
    FROM notifications n JOIN bookings b ON b.id = n.booking_id JOIN shops s ON s.id = b.shop_id JOIN menus m ON m.id = b.menu_id JOIN customers c ON c.id = b.customer_id
    WHERE n.id IN (${claimed.map(() => '?').join(',')})`).all(...claimed.map((c) => c.id)) as Row[];

  const q = new JobQueue(5); // 同時送信数を 5 に制限（再試行は DB 側の attempts とバックオフで行うので、ジョブ自体の retries は 0）
  const stats = { sent: 0, failed: 0, skipped: 0 };
  const done = (id: number, status: string, channel: string | null, err: string | null, nextAt?: string) =>
    d.db.prepare('UPDATE notifications SET status = ?, channel = ?, last_error = ?, claimed_at = NULL, send_at = COALESCE(?, send_at) WHERE id = ?').run(status, channel, err, nextAt ?? null, id);

  await Promise.all(rows.map((r) => q.add(async () => {
    // 送る直前に状態を再確認（キャンセル済みの予約にリマインドを送らない）
    if (r.kind !== 'cancellation' && r.status !== 'confirmed') return void (done(r.id, 'skipped', null, 'booking_not_confirmed'), stats.skipped++);
    const msg = compose(r);
    try {
      if (r.line_user_id && d.line) {
        await pushText(r.line_user_id, msg.text, d.line.token, { f: d.line.f, retryKey: retryKey(r.id) });
        done(r.id, 'sent', 'line', null);
      } else if (r.email && d.mail) {
        await sendWithResend({ from: d.mail.from, to: r.email, subject: msg.subject, text: msg.text, html: `<p>${escapeHtml(msg.text).replace(/\n/g, '<br>')}</p>` }, { apiKey: d.mail.apiKey, idempotencyKey: `notification-${r.id}`, fetchImpl: d.mail.fetchImpl });
        done(r.id, 'sent', 'email', null);
      } else return void (done(r.id, 'skipped', null, 'no_channel'), stats.skipped++);
      stats.sent++;
    } catch (e) {
      const last = r.attempts >= (d.maxAttempts ?? 5);
      done(r.id, last ? 'failed' : 'pending', null, String((e as Error).message).slice(0, 300), last ? undefined : new Date(now.getTime() + Math.min(3600, 30 * 2 ** r.attempts) * 1000).toISOString());
      if (last) stats.failed++;
    }
  }, { retries: 0 }).catch(() => undefined)));
  await q.close();
  return stats;
}
