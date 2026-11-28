/**
 * 冪等なメッセージ消費（受信箱パターン）。Kafka・RabbitMQ・SQS・Pub/Sub など「少なくとも 1 回」届く配信で、
 * 同じメッセージ ID の二重処理を防ぐ。処理中・完了を記録し、失敗したら次の配信でやり直せる。
 * 保存先は InboxStore を実装して差し替える（DB の一意制約・Redis SET NX など）。
 */
export type InboxState = 'processing' | 'done';
export interface InboxStore {
  /** 原子的に: 無い・期限切れの processing なら processing にして true。既に done / 有効な processing なら false */
  begin(id: string, now: number, leaseMs: number): boolean;
  complete(id: string, now: number): void;
  /** 失敗時: 次の配信で再処理できるように記録を消す */
  abort(id: string): void;
}
export class MemoryInboxStore implements InboxStore {
  private readonly rows = new Map<string, { state: InboxState; until: number }>();
  constructor(private readonly doneTtlMs = 7 * 24 * 3600_000) {}
  begin(id: string, now: number, leaseMs: number): boolean {
    const r = this.rows.get(id);
    if (r && r.until > now) return false;
    this.rows.set(id, { state: 'processing', until: now + leaseMs });
    return true;
  }
  complete(id: string, now: number) {
    this.rows.set(id, { state: 'done', until: now + this.doneTtlMs });
  }
  abort(id: string) {
    this.rows.delete(id);
  }
  get size() {
    return this.rows.size;
  }
}

export type ConsumeResult<T> = { status: 'processed'; value: T } | { status: 'duplicate' };
/**
 * 1 件を処理する。重複なら handler を呼ばず duplicate を返す（ブローカーには ack してよい）。
 * handler が例外を投げたら記録を消して再スローする（nack して再配信させる）。
 * 注意: 副作用が DB など同じトランザクションに入らない場合、handler 自身も冪等にしておく（完了記録の直前で落ちると再実行される）。
 */
export async function consumeOnce<T>(
  store: InboxStore,
  messageId: string,
  handler: () => Promise<T>,
  opts: { leaseMs?: number; now?: () => number } = {},
): Promise<ConsumeResult<T>> {
  if (!messageId) throw new Error('messageId が空です（ブローカーのメッセージ ID か、本文のビジネスキーを使う）');
  const now = opts.now ?? Date.now;
  if (!store.begin(messageId, now(), opts.leaseMs ?? 60_000)) return { status: 'duplicate' };
  try {
    const value = await handler();
    store.complete(messageId, now());
    return { status: 'processed', value };
  } catch (e) {
    store.abort(messageId);
    throw e;
  }
}

/** メッセージ ID が無いブローカー向け: 本文から決定的な ID を作る（キー順を揃えた JSON のハッシュ代わりの文字列） */
export function businessKey(parts: Record<string, string | number>): string {
  return Object.keys(parts).sort().map((k) => `${k}=${encodeURIComponent(String(parts[k]))}`).join('&');
}
