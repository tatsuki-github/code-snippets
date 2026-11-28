/**
 * Firestore（ネイティブ モード）の型付きリポジトリ（公式 SDK @google-cloud/firestore・ADC）。鍵ファイルは使わない。
 * 認証は ADC: Cloud Run / Functions ではアタッチしたサービスアカウント、ローカルでは `gcloud auth application-default login`。
 * 提供: withConverter による型付け・get（なければ undefined）・create（既存なら DocumentAlreadyExistsError）・
 * lastUpdateTime の前提条件での更新（楽観ロック）・カーソル（startAfter）でのページング・トランザクション・
 * バッチ書き込み（500 件ずつ）・BulkWriter による大量削除。
 * 再試行は SDK 既定に任せる（トランザクションは ABORTED のとき SDK が関数ごと再実行する）。
 */
import { FieldPath, Timestamp } from '@google-cloud/firestore';
import type {
  CollectionReference, DocumentData, DocumentReference, DocumentSnapshot, Firestore, FirestoreDataConverter,
  PartialWithFieldValue, Query, QueryDocumentSnapshot, UpdateData,
} from '@google-cloud/firestore';

/** gRPC のステータスコード（SDK の GrpcStatus は型だけで実行時には公開されていないため、使う分を書く）。 */
export const GRPC_CODE = { NOT_FOUND: 5, ALREADY_EXISTS: 6, FAILED_PRECONDITION: 9, ABORTED: 10 } as const;

export class FirestoreRepositoryError extends Error {
  constructor(message: string, readonly code?: number, options?: { cause?: unknown }) { super(message, options); this.name = 'FirestoreRepositoryError'; }
}
export class DocumentAlreadyExistsError extends FirestoreRepositoryError { constructor(m: string, o?: { cause?: unknown }) { super(m, GRPC_CODE.ALREADY_EXISTS, o); this.name = 'DocumentAlreadyExistsError'; } }
export class DocumentNotFoundError extends FirestoreRepositoryError { constructor(m: string, o?: { cause?: unknown }) { super(m, GRPC_CODE.NOT_FOUND, o); this.name = 'DocumentNotFoundError'; } }
/** lastUpdateTime が一致しない（他の誰かが先に更新した）。読み直してから再実行する。 */
export class StaleDocumentError extends FirestoreRepositoryError { constructor(m: string, o?: { cause?: unknown }) { super(m, GRPC_CODE.FAILED_PRECONDITION, o); this.name = 'StaleDocumentError'; } }

export const grpcCodeOf = (e: unknown): number | undefined => {
  const c = e && typeof e === 'object' ? (e as { code?: unknown }).code : undefined;
  return typeof c === 'number' ? c : undefined;
};

/**
 * 型付きの変換器。parse で読み取り時に形を確かめる（Firestore はスキーマを強制しないため、古いデータや他のクライアントの書き込みに備える）。
 * 書き込みはそのまま（undefined のフィールドは SDK が拒むので、使わないフィールドは省くか ignoreUndefinedProperties を設定する）。
 */
export function typedConverter<T extends DocumentData>(parse: (data: DocumentData, id: string) => T): FirestoreDataConverter<T, DocumentData> {
  return {
    toFirestore: (model: PartialWithFieldValue<T>) => model as DocumentData,
    fromFirestore: (snapshot: QueryDocumentSnapshot) => parse(snapshot.data(), snapshot.id),
  };
}

export interface StoredDocument<T> { id: string; data: T; updateTime: Timestamp; createTime?: Timestamp }
export interface Page<T> { items: StoredDocument<T>[]; nextCursor?: string }
type CursorValue = string | number | boolean | null;

const toStored = <T>(snap: DocumentSnapshot<T, DocumentData>): StoredDocument<T> | undefined => {
  const data = snap.exists ? snap.data() : undefined;
  if (data === undefined || !snap.updateTime) return undefined;
  return { id: snap.id, data, updateTime: snap.updateTime, createTime: snap.createTime };
};

// カーソルは「並べ替えフィールドの値と文書 ID」を base64url の JSON にする（API の応答にそのまま返せる）。Timestamp は秒・ナノ秒で持つ。
const encodeCursor = (value: unknown, id: string) => {
  const v = value instanceof Timestamp ? { $ts: [value.seconds, value.nanoseconds] } : value;
  if (v !== null && typeof v === 'object' && !('$ts' in v)) throw new TypeError('並べ替えフィールドは文字列・数値・真偽値・null・Timestamp にしてください');
  return Buffer.from(JSON.stringify([v, id])).toString('base64url');
};
const decodeCursor = (cursor: string): [CursorValue | Timestamp, string] => {
  let parsed: unknown;
  try { parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')); } catch { throw new RangeError('カーソルが不正です'); }
  if (!Array.isArray(parsed) || parsed.length !== 2 || typeof parsed[1] !== 'string') throw new RangeError('カーソルが不正です');
  const [v, id] = parsed as [unknown, string];
  if (v && typeof v === 'object' && '$ts' in v) { const [s, n] = (v as { $ts: [number, number] }).$ts; return [new Timestamp(s, n), id]; }
  if (v !== null && typeof v === 'object') throw new RangeError('カーソルが不正です');
  return [v as CursorValue, id];
};

export class FirestoreRepository<T extends DocumentData> {
  readonly collection: CollectionReference<T, DocumentData>;
  constructor(private readonly db: Firestore, readonly collectionPath: string, converter: FirestoreDataConverter<T, DocumentData>) {
    this.collection = db.collection(collectionPath).withConverter(converter);
  }

  ref(id: string): DocumentReference<T, DocumentData> {
    // 文書 ID は 1〜1500 バイト。'/' を含むとサブコレクションのパスになってしまうので拒否する。'.' '..' と __.*__ は予約。
    if (!id || id.includes('/') || id === '.' || id === '..' || /^__.*__$/.test(id) || Buffer.byteLength(id) > 1500) throw new RangeError(`文書 ID が不正です: ${JSON.stringify(id)}`);
    return this.collection.doc(id);
  }

  /** 取得する。存在しなければ undefined。 */
  async get(id: string): Promise<StoredDocument<T> | undefined> {
    return toStored(await this.ref(id).get());
  }

  /** 作成する（既に同じ ID があれば DocumentAlreadyExistsError）。冪等にしたい作成（受信イベントの記録など）に向く。 */
  async create(id: string, data: T): Promise<StoredDocument<T>> {
    try {
      const r = await this.ref(id).create(data);
      return { id, data, updateTime: r.writeTime, createTime: r.writeTime };
    } catch (e) {
      if (grpcCodeOf(e) === GRPC_CODE.ALREADY_EXISTS) throw new DocumentAlreadyExistsError(`${this.collectionPath}/${id} は既に存在します`, { cause: e });
      throw e;
    }
  }

  /**
   * 前提条件（lastUpdateTime）付きで部分更新する。get で得た updateTime を渡すと、その後に誰かが更新していれば StaleDocumentError。
   * patch はフィールドパス（'profile.name' など）単位の更新で、変換器は通らない。戻り値は新しい updateTime。
   */
  async update(id: string, patch: UpdateData<DocumentData>, expectedUpdateTime: Timestamp): Promise<Timestamp> {
    try {
      return (await this.ref(id).update(patch, { lastUpdateTime: expectedUpdateTime })).writeTime;
    } catch (e) {
      const code = grpcCodeOf(e);
      if (code === GRPC_CODE.FAILED_PRECONDITION) throw new StaleDocumentError(`${this.collectionPath}/${id} は読み取り後に更新されています`, { cause: e });
      if (code === GRPC_CODE.NOT_FOUND) throw new DocumentNotFoundError(`${this.collectionPath}/${id} が見つかりません`, { cause: e });
      throw e;
    }
  }

  /**
   * 1 ページ分を返す。並べ替えは指定フィールド＋文書 ID（同値でも順序が安定する）。nextCursor を次の呼び出しに渡す。
   * where と orderBy を組み合わせるときは複合インデックスが要る（エラーメッセージに作成用の URL が出る）。
   */
  async list(o: { pageSize?: number; cursor?: string; orderBy?: string; direction?: 'asc' | 'desc' } = {}): Promise<Page<T>> {
    const size = o.pageSize ?? 50;
    if (!Number.isInteger(size) || size < 1 || size > 500) throw new RangeError('pageSize は 1〜500 の整数にしてください');
    const dir = o.direction ?? 'asc';
    let q: Query<T, DocumentData> = o.orderBy ? this.collection.orderBy(o.orderBy, dir).orderBy(FieldPath.documentId(), dir) : this.collection.orderBy(FieldPath.documentId(), dir);
    if (o.cursor) {
      const [value, id] = decodeCursor(o.cursor);
      q = o.orderBy ? q.startAfter(value, id) : q.startAfter(id);
    }
    // 1 件多く読んで「次があるか」を判定する（最後のページで空のページを返さないため）。
    const snap = await q.limit(size + 1).get();
    const docs = snap.docs.slice(0, size);
    const items = docs.map((d) => ({ id: d.id, data: d.data(), updateTime: d.updateTime, createTime: d.createTime }));
    const last = docs[docs.length - 1];
    const nextCursor = snap.docs.length > size && last ? encodeCursor(o.orderBy ? last.get(o.orderBy) : null, last.id) : undefined;
    return { items, nextCursor };
  }

  /**
   * トランザクションで読み取り→変更→書き込みする。mutate は競合時に SDK が再実行するので、副作用を持たせない（純粋関数にする）。
   * mutate が undefined を返したら書き込まない。戻り値は書き込んだ値（書かなければ現在の値）。
   */
  async mutate(id: string, mutate: (current: T | undefined) => T | undefined, o: { maxAttempts?: number } = {}): Promise<T | undefined> {
    const ref = this.ref(id);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? snap.data() : undefined;
      const next = mutate(current);
      if (next === undefined) return current;
      tx.set(ref, next);
      return next;
    }, { maxAttempts: o.maxAttempts ?? 5 });
  }

  /**
   * まとめて set する。chunkSize 件（既定 500）ずつの WriteBatch に分けて順にコミットする。
   * 各バッチの中は原子的だが、バッチ間は原子的ではない（途中で失敗したら、それより前のバッチは書き込み済み）。
   * 1 リクエストは 10 MiB 以下という制限もあるので、大きな文書は chunkSize を下げる。
   */
  async setMany(items: { id: string; data: T }[], o: { chunkSize?: number; merge?: boolean } = {}): Promise<number> {
    const chunk = o.chunkSize ?? 500;
    if (!Number.isInteger(chunk) || chunk < 1 || chunk > 500) throw new RangeError('chunkSize は 1〜500 の整数にしてください');
    let written = 0;
    for (let i = 0; i < items.length; i += chunk) {
      const batch = this.db.batch();
      for (const { id, data } of items.slice(i, i + chunk)) {
        if (o.merge) batch.set(this.ref(id), data, { merge: true });
        else batch.set(this.ref(id), data);
      }
      await batch.commit();
      written += Math.min(chunk, items.length - i);
    }
    return written;
  }

  /**
   * BulkWriter で大量に削除する（原子的ではないが、500/50/5 ルールで流量を徐々に上げ、失敗は再試行する）。
   * 失敗した ID を返す。存在しない文書の削除は成功扱い（冪等）。
   */
  async deleteMany(ids: string[], o: { maxAttempts?: number } = {}): Promise<{ deleted: number; failed: { id: string; code?: number }[] }> {
    const writer = this.db.bulkWriter();
    const maxAttempts = o.maxAttempts ?? 5;
    // 既定でも一部のエラーは再試行されるが、回数を明示する（failedAttempts は試行済みの回数）。
    writer.onWriteError((err) => err.failedAttempts < maxAttempts && [GRPC_CODE.ABORTED, 4, 8, 13, 14].includes(err.code as number));
    const failed: { id: string; code?: number }[] = [];
    let deleted = 0;
    const pending = ids.map((id) => writer.delete(this.ref(id)).then(() => { deleted++; }, (e: unknown) => { failed.push({ id, code: grpcCodeOf(e) }); }));
    await writer.close();
    await Promise.all(pending);
    return { deleted, failed };
  }
}
