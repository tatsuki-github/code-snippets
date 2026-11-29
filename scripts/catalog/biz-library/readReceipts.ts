/**
 * 既読管理と未読件数（チャット・お知らせ・コメント）。ルームごとに「どこまで読んだか」の位置（連番）だけを持ち、
 * 未読件数・メンション数・最初の未読の位置を出す。自分の発言は未読に数えない。ミュート、一括既読、位置の巻き戻し防止に対応。外部ライブラリ不要。
 */
export type Message = { seq: number; authorId: string; mentions?: string[]; deleted?: boolean };
export class ReadStateError extends Error {}

export class ReadState {
  private readonly pointer = new Map<string, number>(); // `${user}\u0000${room}` → 読んだ位置
  private readonly muted = new Set<string>();
  private key(user: string, room: string) { return `${user}\u0000${room}`; }
  /** seq までを既読にする。位置は進むだけ（古い通知で戻らない）。戻り値: 更新後の位置 */
  markRead(user: string, room: string, seq: number): number {
    if (!Number.isInteger(seq) || seq < 0) throw new ReadStateError('seq は 0 以上の整数にしてください');
    const k = this.key(user, room);
    const next = Math.max(this.pointer.get(k) ?? 0, seq);
    this.pointer.set(k, next);
    return next;
  }
  position(user: string, room: string): number { return this.pointer.get(this.key(user, room)) ?? 0; }
  mute(user: string, room: string, on = true) { on ? this.muted.add(this.key(user, room)) : this.muted.delete(this.key(user, room)); }
  isMuted(user: string, room: string) { return this.muted.has(this.key(user, room)); }
  /**
   * 未読の集計。messages は新しい順でも古い順でもよい（そのルームの全件でなく、位置より新しい分だけで足りる）。
   * 自分の発言と削除済みは数えない。ミュート中のルームはメンションがあるときだけ「注意」にする。
   */
  unread(user: string, room: string, messages: Message[]): { count: number; mentions: number; firstUnreadSeq: number | null; badge: 'none' | 'count' | 'mention' } {
    const read = this.position(user, room);
    const fresh = messages.filter((m) => m.seq > read && m.authorId !== user && !m.deleted);
    const mentions = fresh.filter((m) => m.mentions?.includes(user)).length;
    const first = fresh.length ? Math.min(...fresh.map((m) => m.seq)) : null;
    const muted = this.isMuted(user, room);
    return { count: fresh.length, mentions, firstUnreadSeq: first, badge: mentions > 0 ? 'mention' : fresh.length > 0 && !muted ? 'count' : 'none' };
  }
  /** 全ルームを最新まで既読にする（latest: ルーム → 最新の seq） */
  markAllRead(user: string, latest: Record<string, number>) {
    for (const [room, seq] of Object.entries(latest)) this.markRead(user, room, seq);
  }
}
/** 画面に出す件数の表記（99 件を超えたら 99+） */
export const badgeText = (n: number, max = 99) => (n <= 0 ? '' : n > max ? `${max}+` : String(n));
