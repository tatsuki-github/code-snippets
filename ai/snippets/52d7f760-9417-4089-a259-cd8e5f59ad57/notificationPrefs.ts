/**
 * 通知設定の解決（イベント × チャネル）。「この人に、このイベントを、どのチャネルで送るか」を決める。
 * 優先順: 必須（セキュリティなど。利用者が切れない）> 利用者の設定 > 組織の既定 > システムの既定。
 * 夜間の静音時間（日本時間などタイムゾーン指定）は、緊急でない通知を朝まで保留にする。外部ライブラリ不要。
 */
export type Channel = 'email' | 'push' | 'sms' | 'inapp' | 'slack';
export type EventType = string;
export type ChannelMap = Partial<Record<Channel, boolean>>;
export type Prefs = Record<EventType, ChannelMap>;
export type QuietHours = { start: string; end: string; timezone: string }; // 'HH:mm'。start > end なら日をまたぐ（22:00〜07:00）
export type EventDef = { channels: Channel[]; mandatory?: boolean; urgent?: boolean };
export type Decision = { channels: Channel[]; deferUntilQuietEnds: Channel[] };

function minutesOf(hhmm: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) throw new RangeError(`HH:mm で指定してください: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
}
/** now が静音時間に入っているか（タイムゾーンは Intl で解決。夏時間・日またぎに対応） */
export function inQuietHours(now: Date, q: QuietHours): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: q.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const cur = Number(parts.find((p) => p.type === 'hour')!.value) * 60 + Number(parts.find((p) => p.type === 'minute')!.value);
  const s = minutesOf(q.start), e = minutesOf(q.end);
  if (s === e) return false;
  return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}

/**
 * 送るチャネルを決める。
 * - mandatory のイベントは、利用者が切っていても defaults のチャネルすべてへ送る
 * - それ以外は、利用者の設定 → 組織の既定 → システムの既定の順に、チャネルごとに最初に見つかった値を使う
 * - 静音時間中は、urgent でない通知のうち push / sms を保留にする（メール・アプリ内は静かなので送る）
 */
export function resolveNotification(
  event: EventType,
  ctx: { defs: Record<EventType, EventDef>; org?: Prefs; user?: Prefs; quiet?: QuietHours; now?: Date },
): Decision {
  const def = ctx.defs[event];
  if (!def) throw new Error(`未定義のイベントです: ${event}`);
  const enabled = def.channels.filter((ch) => {
    if (def.mandatory) return true;
    const u = ctx.user?.[event]?.[ch];
    if (u !== undefined) return u;
    return ctx.org?.[event]?.[ch] ?? true; // システムの既定: defs に載っているチャネルは有効
  });
  const quiet = !def.urgent && !def.mandatory && ctx.quiet && inQuietHours(ctx.now ?? new Date(), ctx.quiet);
  const deferred: Channel[] = quiet ? enabled.filter((ch) => ch === 'push' || ch === 'sms') : [];
  return { channels: enabled.filter((ch) => !deferred.includes(ch)), deferUntilQuietEnds: deferred };
}

/** 利用者が保存しようとした設定から、切れないイベントの変更を取り除く（画面と API の両方で通す） */
export function sanitizeUserPrefs(prefs: Prefs, defs: Record<EventType, EventDef>): Prefs {
  const out: Prefs = {};
  for (const [event, map] of Object.entries(prefs)) {
    const def = defs[event];
    if (!def || def.mandatory) continue;
    const clean: ChannelMap = {};
    for (const ch of def.channels) if (typeof map[ch] === 'boolean') clean[ch] = map[ch];
    out[event] = clean;
  }
  return out;
}
