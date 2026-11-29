// メール配信の停止リスト: バウンス・苦情・配信停止のイベントから、送ってはいけないアドレスを判定する。
// ハードバウンス・苦情・配信停止は即停止、ソフトバウンスは期間内に規定回数で停止。自己完結（外部依存なし）。

export type MailEventType =
  "hard_bounce" | "soft_bounce" | "complaint" | "unsubscribe" | "delivered";

export interface MailEvent {
  email: string;
  type: MailEventType;
  /** 発生時刻（ミリ秒） */
  at: number;
}

export type SuppressReason =
  "hard_bounce" | "soft_bounce_limit" | "complaint" | "unsubscribe";

export interface Suppression {
  email: string;
  reason: SuppressReason;
  since: number;
}

export interface SuppressionOptions {
  /** ソフトバウンスで停止するまでの回数（既定 3） */
  softBounceLimit?: number;
  /** ソフトバウンスを数える期間（ミリ秒・既定 7 日） */
  softBounceWindowMs?: number;
}

/** メールアドレスの正規化（前後空白除去・小文字化）。Gmail のドット・+ タグは別物として扱う。 */
export function normalizeEmail(email: string): string {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    throw new TypeError(`メールアドレスの形式が不正です: ${email}`);
  return e;
}

/** イベントを時刻順に処理し、停止対象の一覧を返す。配信成功が来るとソフトバウンスの回数は 0 に戻る。 */
export function buildSuppressions(
  events: readonly MailEvent[],
  opts: SuppressionOptions = {},
): Suppression[] {
  const limit = opts.softBounceLimit ?? 3;
  const windowMs = opts.softBounceWindowMs ?? 7 * 24 * 3600 * 1000;
  if (!Number.isInteger(limit) || limit < 1)
    throw new RangeError("softBounceLimit は 1 以上の整数");
  if (!(windowMs > 0)) throw new RangeError("softBounceWindowMs は正の数");
  const sorted = [...events].sort((a, b) => a.at - b.at);
  const result = new Map<string, Suppression>();
  const soft = new Map<string, number[]>();
  for (const ev of sorted) {
    const email = normalizeEmail(ev.email);
    if (result.has(email)) continue; // 最初の停止理由を保つ
    if (ev.type === "delivered") {
      soft.delete(email);
    } else if (ev.type === "soft_bounce") {
      const times = (soft.get(email) ?? []).filter(
        (t) => ev.at - t <= windowMs,
      );
      times.push(ev.at);
      soft.set(email, times);
      if (times.length >= limit)
        result.set(email, { email, reason: "soft_bounce_limit", since: ev.at });
    } else {
      result.set(email, { email, reason: ev.type, since: ev.at });
    }
  }
  return [...result.values()].sort(
    (a, b) => a.since - b.since || a.email.localeCompare(b.email),
  );
}

/** 宛先一覧から停止対象を除く。重複と形式不正も除き、除いた理由を返す。 */
export function filterRecipients(
  recipients: readonly string[],
  suppressions: readonly Suppression[],
): {
  send: string[];
  skipped: {
    email: string;
    reason: SuppressReason | "duplicate" | "invalid";
  }[];
} {
  const blocked = new Map(
    suppressions.map((s) => [normalizeEmail(s.email), s.reason]),
  );
  const seen = new Set<string>();
  const send: string[] = [];
  const skipped: {
    email: string;
    reason: SuppressReason | "duplicate" | "invalid";
  }[] = [];
  for (const raw of recipients) {
    let email: string;
    try {
      email = normalizeEmail(raw);
    } catch {
      skipped.push({ email: raw, reason: "invalid" });
      continue;
    }
    if (seen.has(email)) {
      skipped.push({ email, reason: "duplicate" });
      continue;
    }
    seen.add(email);
    const reason = blocked.get(email);
    if (reason) skipped.push({ email, reason });
    else send.push(email);
  }
  return { send, skipped };
}
