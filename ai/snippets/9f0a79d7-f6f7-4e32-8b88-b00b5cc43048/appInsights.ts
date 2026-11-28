/**
 * Azure Monitor OpenTelemetry Distro（@azure/monitor-opentelemetry の useAzureMonitor）で、Node.js アプリに Application Insights を入れる。
 * - 接続文字列は環境変数 APPLICATIONINSIGHTS_CONNECTION_STRING（App Service / Container Apps のアプリ設定に入れる）。
 * - マネージド ID で送る（Entra 認証）なら credential に DefaultAzureCredential / ManagedIdentityCredential を渡す。
 *   Application Insights リソースで、その ID に「Monitoring Metrics Publisher」ロールが要る（ローカル認証を無効にするなら必須）。
 * - サンプリング: samplingRatio（0〜1。割合）か tracesPerSecond（毎秒の上限。Distro の既定は 5）。割合を使うときは tracesPerSecond を 0 にする。
 * - クラウド ロール名（アプリケーション マップの名前）は service.name、ロール インスタンスは service.instance.id。
 * 注意:
 *   - 起動の最初に読み込む。http・pg・redis などの計装は、それらのモジュールが読み込まれる前に useAzureMonitor が呼ばれている必要がある。
 *     Express: node --import ./telemetry.js server.js（ESM）/ server.ts の 1 行目で import './telemetry'（CJS）。
 *     Next.js: instrumentation.ts の register() で NEXT_RUNTIME === 'nodejs' のときだけ動的 import する（Edge では動かない）。
 *   - 二度呼ぶと前の SDK を止めて作り直し、テレメトリが欠ける。開発サーバーの再読み込みでも 1 回だけにするため globalThis に印を付ける。
 *   - 取り込み量（GB）で課金される。本番はサンプリングと、ヘルスチェックの除外を検討する。
 *   - App Service の「Application Insights を有効にする」（自動計装）と同時に使わない（二重に送られる）。
 */
import { shutdownAzureMonitor, useAzureMonitor, type AzureMonitorOpenTelemetryOptions } from '@azure/monitor-opentelemetry';
import type { TokenCredential } from '@azure/identity';
import { resources } from '@opentelemetry/sdk-node';

export interface AppInsightsOptions {
  /** クラウド ロール名（例: 'orders-api'、'web'）。アプリケーション マップに出る。 */
  roleName: string;
  /** ロール インスタンス（既定はホスト名。App Service では WEBSITE_INSTANCE_ID を Distro が自動で付ける）。 */
  roleInstance?: string;
  /** 同じシステムの別のサービスをまとめる名前（service.namespace）。 */
  namespace?: string;
  serviceVersion?: string;
  /** deployment.environment.name（production / staging など）。 */
  environment?: string;
  /** 既定は環境変数 APPLICATIONINSIGHTS_CONNECTION_STRING。 */
  connectionString?: string;
  /** マネージド ID などで送る（Entra 認証）。 */
  credential?: TokenCredential;
  /** 0〜1 の割合でトレースを残す。指定すると tracesPerSecond は使わない。 */
  samplingRatio?: number;
  /** 毎秒のトレース数の上限（Distro の既定 5）。samplingRatio と同時には使わない。 */
  tracesPerSecond?: number;
  /** ライブ メトリック（既定 true）。 */
  enableLiveMetrics?: boolean;
  /** 計装の有効・無効（例: { postgreSql: { enabled: true }, redis: { enabled: false } }）。 */
  instrumentationOptions?: AzureMonitorOpenTelemetryOptions['instrumentationOptions'];
  /** 接続文字列がないとき例外にする（本番で付け忘れに気づく）。既定は NODE_ENV === 'production'。 */
  required?: boolean;
}

type Env = Record<string, string | undefined>;

/** 接続文字列の形を確かめる（InstrumentationKey と IngestionEndpoint を含む）。値そのものはログに出さない。 */
export function isValidConnectionString(cs: string | undefined): cs is string {
  if (!cs) return false;
  const parts = Object.fromEntries(cs.split(';').filter(Boolean).map((p) => { const i = p.indexOf('='); return [p.slice(0, i).trim().toLowerCase(), p.slice(i + 1).trim()]; }));
  return /^[0-9a-f-]{36}$/i.test(parts.instrumentationkey ?? '') && /^https:\/\//.test(parts.ingestionendpoint ?? '');
}

/** useAzureMonitor に渡すオプションを作る（テストできるように切り離す）。 */
export function buildAzureMonitorOptions(o: AppInsightsOptions, env: Env = process.env): AzureMonitorOpenTelemetryOptions {
  const connectionString = o.connectionString ?? env.APPLICATIONINSIGHTS_CONNECTION_STRING;
  if (!isValidConnectionString(connectionString)) throw new Error('APPLICATIONINSIGHTS_CONNECTION_STRING が未設定か、形式が不正です');
  if (!o.roleName.trim()) throw new Error('roleName（クラウド ロール名）を指定してください');
  if (o.samplingRatio !== undefined && !(o.samplingRatio >= 0 && o.samplingRatio <= 1)) throw new Error('samplingRatio は 0〜1 で指定してください');
  if (o.samplingRatio !== undefined && o.tracesPerSecond !== undefined) throw new Error('samplingRatio と tracesPerSecond は同時に指定できません');

  const attributes: Record<string, string> = { 'service.name': o.roleName };
  if (o.roleInstance) attributes['service.instance.id'] = o.roleInstance;
  if (o.namespace) attributes['service.namespace'] = o.namespace;
  const version = o.serviceVersion ?? env.APP_VERSION ?? env.npm_package_version;
  if (version) attributes['service.version'] = version;
  const environment = o.environment ?? env.APP_ENV ?? env.NODE_ENV;
  if (environment) attributes['deployment.environment.name'] = environment;

  return {
    azureMonitorExporterOptions: { connectionString, ...(o.credential && { credential: o.credential }) },
    resource: resources.resourceFromAttributes(attributes),
    // 割合を使うときは毎秒の上限（既定 5）を 0 にしないと割合が効かない
    ...(o.samplingRatio !== undefined ? { samplingRatio: o.samplingRatio, tracesPerSecond: 0 } : {}),
    ...(o.tracesPerSecond !== undefined ? { tracesPerSecond: o.tracesPerSecond } : {}),
    enableLiveMetrics: o.enableLiveMetrics ?? true,
    ...(o.instrumentationOptions && { instrumentationOptions: o.instrumentationOptions }),
  };
}

const STARTED = Symbol.for('app.appInsights.started');
const g = globalThis as unknown as Record<symbol, { roleName: string } | undefined>;

export type StartResult = { started: true } | { started: false; reason: 'already-started' | 'no-connection-string' };

/**
 * Application Insights を開始する（プロセスで 1 回だけ）。接続文字列がないときは、required なら例外、そうでなければ何もしない。
 * 起動の最初に呼ぶこと（後から読み込まれたモジュールしか計装されない）。
 */
export function startAppInsights(o: AppInsightsOptions, env: Env = process.env): StartResult {
  if (g[STARTED]) {
    if (g[STARTED].roleName !== o.roleName) console.warn('[appInsights] すでに別のロール名で開始済みです', { current: g[STARTED].roleName, requested: o.roleName });
    return { started: false, reason: 'already-started' };
  }
  const cs = o.connectionString ?? env.APPLICATIONINSIGHTS_CONNECTION_STRING;
  if (!cs) {
    if (o.required ?? env.NODE_ENV === 'production') throw new Error('APPLICATIONINSIGHTS_CONNECTION_STRING が未設定です');
    console.info('[appInsights] 接続文字列がないため送信しません（開発環境）');
    return { started: false, reason: 'no-connection-string' };
  }
  useAzureMonitor(buildAzureMonitorOptions(o, env));
  g[STARTED] = { roleName: o.roleName };
  return { started: true };
}

/** 送り残しを送って止める（SIGTERM・テスト用）。開始していなければ何もしない。 */
export async function stopAppInsights(): Promise<void> {
  if (!g[STARTED]) return;
  g[STARTED] = undefined;
  await shutdownAzureMonitor();
}

/**
 * SIGTERM / SIGINT で送り残しを送ってから終了する（App Service・コンテナーの停止時）。
 * 既存のシャットダウン処理（サーバーの close）があるなら、そちらの最後で stopAppInsights() を呼ぶ方がよい。
 */
export function stopAppInsightsOnSignal(proc: Pick<NodeJS.Process, 'once' | 'exit'> = process, timeoutMs = 5000): void {
  const handler = (signal: string) => {
    const timer = setTimeout(() => proc.exit(1), timeoutMs);
    void stopAppInsights()
      .catch((e: unknown) => console.error('[appInsights] 停止に失敗', { signal, error: e instanceof Error ? e.message : String(e) }))
      .finally(() => {
        clearTimeout(timer);
        proc.exit(0);
      });
  };
  proc.once('SIGTERM', () => handler('SIGTERM'));
  proc.once('SIGINT', () => handler('SIGINT'));
}
