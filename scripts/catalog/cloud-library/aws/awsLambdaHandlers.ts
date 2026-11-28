/**
 * AWS Lambda のハンドラーの雛形（Node.js・@types/aws-lambda の型・公式の型定義版）。
 * - API Gateway HTTP API（ペイロード v2）: JSON 本文の検証（base64・Content-Type・サイズ）・HttpError → JSON のエラー応答・想定外は 500（requestId 付き）。
 * - S3 イベント通知: キーの URL デコード（'+' は空白）・テストイベント（Records なし）の無視・失敗したら最後にまとめて投げて再試行させる。
 * - EventBridge のスケジュール: 予定時刻と残り時間を渡す。
 * - SQS: batchItemFailures で部分失敗を返す（イベントソースマッピングで ReportBatchItemFailures を有効にする）。FIFO は最初の失敗以降を全部返す。
 * AWS SDK のクライアントはハンドラーの外（モジュールの読み込み時）で作り、ウォームスタートで使い回す。
 */
import type {
  APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2, Context, S3Event, SQSBatchResponse, SQSEvent, SQSRecord, ScheduledEvent,
} from 'aws-lambda';

/** 呼び出し側の誤りを表す。status と code がそのまま応答になる（message は利用者に見せてよい文にする）。 */
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: unknown) { super(message); this.name = 'HttpError'; }
}

type Headers = Record<string, string>;
const log = (level: 'info' | 'warn' | 'error', msg: string, extra: Record<string, unknown> = {}) =>
  console[level](JSON.stringify({ level, msg, ...extra }));

export function json(status: number, body: unknown, headers: Headers = {}): APIGatewayProxyStructuredResultV2 {
  return { statusCode: status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers }, body: status === 204 ? '' : JSON.stringify(body) };
}

/** 本文を JSON として読み、validate に通す（zod の schema.parse 等をそのまま渡せる）。v2 のヘッダー名は小文字。 */
export function parseJsonBody<T>(event: APIGatewayProxyEventV2, validate: (value: unknown) => T, maxBytes = 1024 * 1024): T {
  const ct = event.headers?.['content-type'] ?? '';
  if (!/^application\/(.+\+)?json\b/i.test(ct)) throw new HttpError(415, 'unsupported_media_type', 'Content-Type は application/json にしてください');
  const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : '';
  if (Buffer.byteLength(raw, 'utf8') > maxBytes) throw new HttpError(413, 'payload_too_large', `本文は ${maxBytes} バイトまでです`);
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new HttpError(400, 'invalid_json', '本文が JSON として読めません'); }
  try { return validate(value); } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'validation_failed', '入力が不正です', e instanceof Error ? e.message : undefined);
  }
}

export type HttpResult = APIGatewayProxyStructuredResultV2 | { status?: number; body?: unknown; headers?: Headers };
const isStructured = (r: HttpResult): r is APIGatewayProxyStructuredResultV2 => typeof (r as { statusCode?: unknown }).statusCode === 'number';
export interface HttpHandlerOptions { /** CORS を Lambda 側で返す場合の許可オリジン（HTTP API の CORS 設定を使うなら不要）。 */ allowOrigin?: string }

/** HTTP API（v2）のハンドラーを作る。fn は { status, body } か完成した応答を返す。 */
export function httpHandler(fn: (event: APIGatewayProxyEventV2, ctx: Context) => Promise<HttpResult>, o: HttpHandlerOptions = {}) {
  const extra: Headers = o.allowOrigin ? { 'access-control-allow-origin': o.allowOrigin, vary: 'origin' } : {};
  return async (event: APIGatewayProxyEventV2, ctx: Context): Promise<APIGatewayProxyStructuredResultV2> => {
    try {
      const r = await fn(event, ctx);
      if (isStructured(r)) return { ...r, headers: { ...extra, ...r.headers } };
      const plain = r as { status?: number; body?: unknown; headers?: Headers };
      return json(plain.status ?? 200, plain.body ?? null, { ...extra, ...plain.headers });
    } catch (e) {
      if (e instanceof HttpError) {
        if (e.status >= 500) log('error', e.message, { requestId: ctx.awsRequestId, code: e.code });
        return json(e.status, { error: { code: e.code, message: e.message, ...(e.details === undefined ? {} : { details: e.details }) } }, extra);
      }
      // 想定外の例外は中身を返さない（スタックや SQL 等の漏えいを防ぐ）。requestId で CloudWatch Logs を引けるようにする
      log('error', '想定外のエラー', { requestId: ctx.awsRequestId, path: event.rawPath, error: e instanceof Error ? e.stack : String(e) });
      return json(500, { error: { code: 'internal_error', message: 'サーバーでエラーが発生しました', requestId: ctx.awsRequestId } }, extra);
    }
  };
}

export interface S3ObjectRef { bucket: string; key: string; size: number; eventName: string; versionId?: string; sequencer?: string }

/** S3 の通知のキーは URL エンコード（空白は '+'）されて届く。デコードしないと日本語・空白入りのキーで NoSuchKey になる。 */
export const decodeS3Key = (key: string) => decodeURIComponent(key.replace(/\+/g, ' '));
export function s3ObjectsFromEvent(event: S3Event): S3ObjectRef[] {
  return (event.Records ?? []).map((r) => ({
    bucket: r.s3.bucket.name, key: decodeS3Key(r.s3.object.key), size: r.s3.object.size ?? 0,
    eventName: r.eventName, versionId: r.s3.object.versionId, sequencer: r.s3.object.sequencer,
  }));
}

/** S3 通知のハンドラー。全レコードを試し、1 つでも失敗したら最後に投げる（非同期呼び出しの再試行で全件が再実行されるので冪等に）。 */
export function s3Handler(fn: (obj: S3ObjectRef, ctx: Context) => Promise<void>) {
  return async (event: S3Event, ctx: Context): Promise<void> => {
    const failed: string[] = [];
    for (const obj of s3ObjectsFromEvent(event)) {
      try { await fn(obj, ctx); } catch (e) {
        failed.push(obj.key);
        log('error', 'S3 オブジェクトの処理に失敗', { requestId: ctx.awsRequestId, bucket: obj.bucket, key: obj.key, error: e instanceof Error ? e.message : String(e) });
      }
    }
    if (failed.length) throw new Error(`${failed.length} 件の S3 オブジェクトの処理に失敗しました`);
  };
}

/** EventBridge（スケジュール）のハンドラー。scheduledAt は予定時刻（実行が遅れても同じ値なので、冪等キーに使える）。 */
export function scheduledHandler(fn: (info: { scheduledAt: Date; rule?: string; remainingMs: () => number }, ctx: Context) => Promise<void>) {
  return async (event: ScheduledEvent, ctx: Context): Promise<void> => {
    const info = { scheduledAt: new Date(event.time), rule: event.resources?.[0], remainingMs: () => ctx.getRemainingTimeInMillis() };
    log('info', 'スケジュール実行', { requestId: ctx.awsRequestId, scheduledAt: event.time, rule: info.rule });
    await fn(info, ctx);
  };
}

export interface SqsHandlerOptions<T> {
  /** 本文の解釈（既定 JSON.parse）。解釈に失敗したレコードも失敗として返す（maxReceiveCount 後に DLQ へ）。 */
  parse?: (body: string, record: SQSRecord) => T;
  /** FIFO キュー。最初の失敗以降は処理せずに全部失敗として返し、順序を守る。 */
  fifo?: boolean;
}

/** SQS のハンドラー。成功したレコードだけが削除され、batchItemFailures の分は再配信される。 */
export function sqsHandler<T = unknown>(fn: (body: T, record: SQSRecord, ctx: Context) => Promise<void>, o: SqsHandlerOptions<T> = {}) {
  const parse = o.parse ?? ((b: string) => JSON.parse(b) as T);
  return async (event: SQSEvent, ctx: Context): Promise<SQSBatchResponse> => {
    const batchItemFailures: SQSBatchResponse['batchItemFailures'] = [];
    for (const record of event.Records) {
      if (o.fifo && batchItemFailures.length) { batchItemFailures.push({ itemIdentifier: record.messageId }); continue; }
      try { await fn(parse(record.body, record), record, ctx); } catch (e) {
        batchItemFailures.push({ itemIdentifier: record.messageId });
        log('warn', 'SQS レコードの処理に失敗', { requestId: ctx.awsRequestId, messageId: record.messageId, receiveCount: record.attributes.ApproximateReceiveCount, error: e instanceof Error ? e.message : String(e) });
      }
    }
    return { batchItemFailures };
  };
}
