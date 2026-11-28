/**
 * Cloud Run functions（Cloud Functions 第 2 世代）のハンドラー（公式 @google-cloud/functions-framework）。
 * 提供: HTTP 関数（メソッド・Content-Type・JSON の検証と統一したエラー応答）、
 * CloudEvent の Pub/Sub メッセージ（messagePublished。base64 のデコード）、
 * Cloud Storage のオブジェクト作成（finalized）イベント。登録は functions.http / functions.cloudEvent。
 * 認証は実行サービスアカウント（ADC）。関数から他の GCP API を呼ぶときも鍵ファイルは使わない。
 * Pub/Sub の Push を自前の HTTP で受ける（SDK なし）場合は biz-library の pubsubPush を使う。ここは Eventarc 経由の CloudEvent。
 */
import * as functions from '@google-cloud/functions-framework';
import type { CloudEvent, Request, Response } from '@google-cloud/functions-framework';

// ---------- HTTP ----------

/** 呼び出し側に見せてよいエラー（status と code を応答に出す）。それ以外の例外は 500 で中身を隠す。 */
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); this.name = 'HttpError'; }
}

export interface JsonHttpOptions<TIn, TOut> {
  /** 本文を検証して型付きの入力にする。不正なら HttpError(400) か任意の Error を投げる（どちらも 400）。 */
  parse: (body: unknown) => TIn;
  handle: (input: TIn, req: Request) => Promise<TOut>;
  /** 既定 ['POST']。 */
  methods?: string[];
  /** 成功時のステータス（既定 200）。 */
  successStatus?: number;
  /** 想定外のエラーの記録（既定 console.error。本文や秘密の値は渡さない）。 */
  logError?: (error: unknown, req: Request) => void;
}

const sendError = (res: Response, status: number, code: string, message: string) => { res.status(status).json({ error: { code, message } }); };

/** JSON を受けて JSON を返す HTTP 関数を作る。Functions Framework は application/json を自動で req.body に解析する。 */
export function jsonHttpHandler<TIn, TOut>(o: JsonHttpOptions<TIn, TOut>): (req: Request, res: Response) => Promise<void> {
  const methods = (o.methods ?? ['POST']).map((m) => m.toUpperCase());
  return async (req, res) => {
    if (req.method === 'OPTIONS') { res.set('Allow', methods.join(', ')).status(204).send(''); return; }
    if (!methods.includes(req.method)) { res.set('Allow', methods.join(', ')); sendError(res, 405, 'method_not_allowed', `${req.method} は使えません`); return; }
    const hasBody = req.method !== 'GET' && req.method !== 'DELETE';
    if (hasBody && !/^application\/json\b/i.test(req.get('content-type') ?? '')) { sendError(res, 415, 'unsupported_media_type', 'Content-Type は application/json にしてください'); return; }
    let input: TIn;
    try {
      input = o.parse(hasBody ? req.body : req.query);
    } catch (e) {
      const he = e instanceof HttpError ? e : new HttpError(400, 'invalid_argument', (e as Error).message);
      sendError(res, he.status, he.code, he.message); return;
    }
    try {
      const out = await o.handle(input, req);
      res.status(o.successStatus ?? 200).json(out ?? null);
    } catch (e) {
      if (e instanceof HttpError) { sendError(res, e.status, e.code, e.message); return; }
      (o.logError ?? ((err, r) => console.error(JSON.stringify({ severity: 'ERROR', message: `HTTP 関数の処理に失敗しました: ${(err as Error)?.message}`, executionId: r.executionId }))))(e, req);
      sendError(res, 500, 'internal', '内部エラーが発生しました');
    }
  };
}

// ---------- CloudEvent 共通 ----------

export interface EventGuards {
  /** 再試行を有効にした関数では失敗が最長 7 日続くので、古すぎるイベントは処理せず捨てる（既定 1 時間）。 */
  maxEventAgeMs?: number;
  /** 初めて見たイベント ID なら true（Firestore の create などで記録する）。少なくとも 1 回配信の重複を除く。 */
  firstSeen?: (eventId: string) => Promise<boolean>;
  now?: () => number;
  log?: (message: string) => void;
}
async function shouldSkip(event: CloudEvent<unknown>, g: EventGuards): Promise<string | undefined> {
  const t = event.time ? Date.parse(event.time) : NaN;
  if (Number.isFinite(t) && (g.now?.() ?? Date.now()) - t > (g.maxEventAgeMs ?? 60 * 60 * 1000)) return `古いイベントを捨てました: ${event.id}`;
  if (g.firstSeen && !(await g.firstSeen(event.id))) return `処理済みのイベントです: ${event.id}`;
  return undefined;
}
/** 形が不正なイベント。再試行しても直らないので、ハンドラーは例外にせず記録して正常終了する。 */
export class InvalidEventError extends Error { constructor(m: string) { super(m); this.name = 'InvalidEventError'; } }

// ---------- Pub/Sub（google.cloud.pubsub.topic.v1.messagePublished） ----------

export const PUBSUB_PUBLISHED = 'google.cloud.pubsub.topic.v1.messagePublished';
export interface PubSubEventData { message?: { data?: string; attributes?: Record<string, string>; messageId?: string; publishTime?: string; orderingKey?: string }; subscription?: string }
export interface DecodedPubSubMessage { messageId: string; data: Buffer; attributes: Record<string, string>; publishTime?: string; orderingKey?: string; subscription?: string }

/** messagePublished の CloudEvent から本文（base64）を厳密にデコードする。 */
export function decodePubSubEvent(event: CloudEvent<PubSubEventData>): DecodedPubSubMessage {
  if (event.type !== PUBSUB_PUBLISHED) throw new InvalidEventError(`想定外のイベント種別です: ${event.type}`);
  const m = event.data?.message;
  if (!m || typeof m.messageId !== 'string' || !m.messageId) throw new InvalidEventError('message.messageId がありません');
  const b64 = m.data ?? '';
  if (typeof b64 !== 'string' || b64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) throw new InvalidEventError(`message.data が base64 ではありません: ${m.messageId}`);
  return { messageId: m.messageId, data: Buffer.from(b64, 'base64'), attributes: m.attributes ?? {}, publishTime: m.publishTime, orderingKey: m.orderingKey || undefined, subscription: event.data?.subscription };
}

/** Pub/Sub トリガーのハンドラーを作る。handle が投げると関数は失敗し、再試行を有効にしていれば再配信される。 */
export function pubSubEventHandler(handle: (message: DecodedPubSubMessage, event: CloudEvent<PubSubEventData>) => Promise<void>, g: EventGuards = {}) {
  const log = g.log ?? ((s: string) => console.warn(s));
  return async (event: CloudEvent<PubSubEventData>): Promise<void> => {
    let message: DecodedPubSubMessage;
    try { message = decodePubSubEvent(event); } catch (e) { if (e instanceof InvalidEventError) { log(e.message); return; } throw e; }
    const skip = await shouldSkip(event, g);
    if (skip) { log(skip); return; }
    await handle(message, event);
  };
}

// ---------- Cloud Storage（google.cloud.storage.object.v1.finalized） ----------

export const STORAGE_FINALIZED = 'google.cloud.storage.object.v1.finalized';
/** StorageObjectData の主なフィールド（size・generation は文字列で届く）。 */
export interface StorageObjectData { bucket?: string; name?: string; contentType?: string; size?: string; generation?: string; metageneration?: string; timeCreated?: string; updated?: string; md5Hash?: string; crc32c?: string }
export interface StorageObject { bucket: string; name: string; contentType?: string; size: number; generation: string; timeCreated?: string }

export function parseStorageObjectEvent(event: CloudEvent<StorageObjectData>): StorageObject {
  if (event.type !== STORAGE_FINALIZED) throw new InvalidEventError(`想定外のイベント種別です: ${event.type}`);
  const d = event.data;
  if (!d?.bucket || !d.name || !d.generation) throw new InvalidEventError('bucket / name / generation がありません');
  const size = Number(d.size ?? 0);
  if (!Number.isSafeInteger(size) || size < 0) throw new InvalidEventError(`size が不正です: ${d.size}`);
  return { bucket: d.bucket, name: d.name, contentType: d.contentType, size, generation: d.generation, timeCreated: d.timeCreated };
}

/**
 * オブジェクト作成イベントのハンドラーを作る。prefix で対象を絞り、フォルダーの目印（末尾 '/'）は無視する。
 * 同じバケットへ書き戻す処理は、出力先を別の接頭辞にしないと自分のイベントで無限に起動する点に注意。
 */
export function storageFinalizedHandler(handle: (object: StorageObject, event: CloudEvent<StorageObjectData>) => Promise<void>, o: EventGuards & { prefix?: string; maxSizeBytes?: number } = {}) {
  const log = o.log ?? ((s: string) => console.warn(s));
  return async (event: CloudEvent<StorageObjectData>): Promise<void> => {
    let obj: StorageObject;
    try { obj = parseStorageObjectEvent(event); } catch (e) { if (e instanceof InvalidEventError) { log(e.message); return; } throw e; }
    if (obj.name.endsWith('/') || (o.prefix && !obj.name.startsWith(o.prefix))) return;
    if (o.maxSizeBytes !== undefined && obj.size > o.maxSizeBytes) { log(`大きすぎるため処理しません: gs://${obj.bucket}/${obj.name}（${obj.size} バイト）`); return; }
    const skip = await shouldSkip(event, o);
    if (skip) { log(skip); return; }
    await handle(obj, event);
  };
}

// ---------- 登録 ----------

/** 関数名とハンドラーを Functions Framework に登録する（デプロイ時の --entry-point / FUNCTION_TARGET と名前を合わせる）。 */
export function registerFunctions(defs: {
  http?: Record<string, (req: Request, res: Response) => Promise<void>>;
  cloudEvent?: Record<string, (event: CloudEvent<never>) => Promise<void>>;
}): void {
  for (const [name, h] of Object.entries(defs.http ?? {})) functions.http(name, h);
  for (const [name, h] of Object.entries(defs.cloudEvent ?? {})) functions.cloudEvent(name, h as (event: CloudEvent<unknown>) => Promise<void>);
}
