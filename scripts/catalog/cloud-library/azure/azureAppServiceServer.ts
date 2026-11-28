/**
 * Azure App Service（Linux・Node 22 LTS の組み込みコンテナー）で動かす Node.js の HTTP サーバーの起動部分。Node の http だけ（express なし）。
 * - process.env.PORT で待ち受ける（App Service が割り当てる。既定 8080。固定の 3000 などでは届かない）。
 * - /healthz: App Service の「正常性チェック」（healthCheckPath）用。終了処理中は 503 を返してロード バランサーから外させる。
 * - SIGTERM（再起動・スケールイン・デプロイ時）で正常終了: 新規受付を止め、処理中の要求を待ち、タイムアウトで強制終了。
 *   ※ 終了までの猶予は短い（Linux の既定で数秒〜。WEBSITES_CONTAINER_STOP_TIME_LIMIT で延ばせるかは Learn の文書で確認）。
 * - 前段（フロントエンド / ARR）が TLS を終端するので、元のスキームと IP は X-Forwarded-Proto / X-Forwarded-For から取る。
 * - keepAliveTimeout をフロントエンドの 230 秒より長くする（短いとフロントが再利用した接続を Node が先に閉じ、断続的に 502 になる）。
 * - WEBSITE_* の環境変数からサイト名・インスタンス ID などを読む（ログの相関用）。
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface AppServiceEnv {
  siteName?: string;
  hostname?: string;
  instanceId?: string;
  resourceGroup?: string;
  /** App Service 上で動いているか（WEBSITE_INSTANCE_ID の有無）。 */
  onAppService: boolean;
}

/** App Service が設定する環境変数を読む（値は秘密ではないが、ログに出すのは必要なものだけに）。 */
export function readAppServiceEnv(env: NodeJS.ProcessEnv = process.env): AppServiceEnv {
  return {
    siteName: env.WEBSITE_SITE_NAME,
    hostname: env.WEBSITE_HOSTNAME,
    instanceId: env.WEBSITE_INSTANCE_ID,
    resourceGroup: env.WEBSITE_RESOURCE_GROUP,
    onAppService: !!env.WEBSITE_INSTANCE_ID,
  };
}

/** 待ち受けるポート。App Service では PORT（WEBSITES_PORT は独自コンテナー用）。ローカルは既定 8080。 */
export function resolvePort(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.PORT ?? '8080';
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`PORT が不正です: ${raw}`);
  return port;
}

/** 元のスキーム（https / http）。X-Forwarded-Proto が複数（a, b）なら最初（クライアント側）を使う。 */
export function originalProto(req: IncomingMessage): 'https' | 'http' {
  const xf = headerOne(req, 'x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (xf === 'https' || xf === 'http') return xf;
  return (req.socket as { encrypted?: boolean }).encrypted ? 'https' : 'http';
}

/**
 * クライアントの IP。X-Forwarded-For は「client, proxy1, proxy2」の順で、偽装できるのは左側。
 * trustedHops = 自分の前にある信頼できるプロキシの数（App Service だけなら 1、Front Door / App Gateway を挟むなら 2）。右から数えて取る。
 * App Service の値は「1.2.3.4:56789」のようにポート付きなので外す（IPv6 は「[::1]:56789」）。
 */
export function clientIp(req: IncomingMessage, trustedHops = 1): string | undefined {
  const list = (headerOne(req, 'x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const picked = list.length >= trustedHops ? list[list.length - trustedHops] : list[0];
  return picked ? stripPort(picked) : req.socket.remoteAddress ?? undefined;
}

function stripPort(v: string): string {
  const v6 = /^\[([^\]]+)\](?::\d+)?$/.exec(v);
  if (v6) return v6[1]!;
  const v4 = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(v);
  return v4 ? v4[1]! : v;
}

function headerOne(req: IncomingMessage, name: string): string | undefined {
  const h = req.headers[name];
  return Array.isArray(h) ? h[0] : h;
}

export type Handler = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

export interface AppServerOptions {
  handler: Handler;
  /** 依存先（DB など）の確認。失敗すると /healthz が 503（App Service はそのインスタンスを外し、続けば入れ替える）。 */
  readiness?: () => Promise<void>;
  /** SIGTERM から強制終了までの猶予（既定 8 秒）。 */
  shutdownTimeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  log?: Pick<Console, 'info' | 'warn' | 'error'>;
}

export interface AppServer {
  server: Server;
  /** 待ち受けを始め、実際のポートを返す。 */
  listen(): Promise<number>;
  /** 正常終了（何度呼んでも 1 回だけ実行）。猶予内に終われば true。 */
  shutdown(reason: string): Promise<boolean>;
  readonly shuttingDown: boolean;
}

export function createAppServer(o: AppServerOptions): AppServer {
  const log = o.log ?? console;
  const env = o.env ?? process.env;
  let shuttingDown = false;
  let shutdownPromise: Promise<boolean> | undefined;

  const server = createServer(async (req, res) => {
    if (req.url === '/healthz' || req.url?.startsWith('/healthz?')) {
      let ok = !shuttingDown;
      if (ok && o.readiness) {
        try { await withTimeout(o.readiness(), 5000); } catch (e) { ok = false; log.warn('readiness 失敗', e instanceof Error ? e.message : e); }
      }
      res.writeHead(ok ? 200 : 503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ status: ok ? 'ok' : shuttingDown ? 'shutting-down' : 'unhealthy', instance: readAppServiceEnv(env).instanceId?.slice(0, 8) }));
      return;
    }
    if (shuttingDown) res.setHeader('connection', 'close'); // 終了中はキープアライブを切って、次の要求を他のインスタンスへ
    try {
      await o.handler(req, res);
    } catch (e) {
      log.error('未処理の例外', e);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ title: 'サーバーでエラーが発生しました' }));
    }
  });
  // App Service のフロントエンドはアイドル接続を最大 230 秒保持して再利用する。Node 側を長くして、先に閉じないようにする。
  server.keepAliveTimeout = 240_000;
  server.headersTimeout = 241_000; // keepAliveTimeout より長く（短いと keep-alive 中の接続が headersTimeout で切れる）
  server.requestTimeout = 300_000; // フロントエンドは 230 秒で要求を打ち切る。長い処理は非同期（キュー + 状態確認）にする

  return {
    server,
    get shuttingDown() { return shuttingDown; },
    listen: () => new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(resolvePort(env), () => {
        server.off('error', reject);
        const port = (server.address() as AddressInfo).port;
        const a = readAppServiceEnv(env);
        log.info(`待ち受け開始: port=${port} site=${a.siteName ?? '(local)'} host=${a.hostname ?? '-'} node=${process.version}`);
        resolve(port);
      });
    }),
    shutdown: (reason) => (shutdownPromise ??= (async () => {
      shuttingDown = true;
      log.info(`終了処理を開始: ${reason}`);
      const closed = new Promise<boolean>((r) => server.close(() => r(true)));
      server.closeIdleConnections(); // 待機中の keep-alive 接続はすぐ閉じる。処理中の接続は応答後に閉じる
      const ok = await Promise.race([closed, sleep(o.shutdownTimeoutMs ?? 8_000).then(() => false)]);
      if (!ok) {
        log.warn('猶予内に終わらなかったため接続を強制的に閉じます');
        server.closeAllConnections();
      }
      return ok;
    })()),
  };
}

/** SIGTERM / SIGINT で shutdown してからプロセスを終える。 */
export function installShutdownHandlers(app: AppServer, exit: (code: number) => void = (c) => process.exit(c)): void {
  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.once(sig, () => { void app.shutdown(sig).then((ok) => exit(ok ? 0 : 1)); });
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms).unref());
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, sleep(ms).then(() => { throw new Error(`タイムアウト（${ms} ms）`); })]);
}
