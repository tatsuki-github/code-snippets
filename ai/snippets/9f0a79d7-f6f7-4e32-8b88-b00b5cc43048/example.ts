/**
 * Application Insights（Azure Monitor OpenTelemetry Distro）の組み込み例。
 *
 * ■ Express（一般の Node.js サーバー）
 *   telemetry.ts を作り、サーバーの「最初」に読み込む:
 *     - ESM: node --import ./dist/telemetry.js ./dist/server.js（package.json の start に書く）
 *     - CJS: server.ts の 1 行目で import './telemetry'（express・pg より前）
 *   App Service のアプリ設定: APPLICATIONINSIGHTS_CONNECTION_STRING、APP_ENV=production
 *   マネージド ID で送るなら、Application Insights リソースで Web アプリの ID に「Monitoring Metrics Publisher」を付ける。
 *
 * ■ Next.js（instrumentation.ts）
 *   export async function register() {
 *     if (process.env.NEXT_RUNTIME === 'nodejs') {
 *       const { startAppInsights } = await import('./lib/appInsights')   // Edge のバンドルに入れないため動的 import
 *       startAppInsights({ roleName: 'web' })
 *     }
 *   }
 *   next.config.ts: serverExternalPackages: ['@azure/monitor-opentelemetry']（バンドルせず node_modules から読む。計装が効かなくなるのを防ぐ）
 *   Sentry / @vercel/otel と同時に OpenTelemetry のプロバイダーを登録しない（どちらか 1 つにする）。
 */
import { DefaultAzureCredential, ManagedIdentityCredential } from '@azure/identity';
import { trace } from '@opentelemetry/api';
import { startAppInsights, stopAppInsightsOnSignal } from './appInsights';

// --- telemetry.ts ---
const onAzure = Boolean(process.env.WEBSITE_SITE_NAME || process.env.CONTAINER_APP_NAME);
startAppInsights({
  roleName: 'orders-api',
  namespace: 'shop',
  // Azure 上ではマネージド ID（ユーザー割り当てなら clientId を渡す）、ローカルでは az login の資格情報
  credential: onAzure
    ? new ManagedIdentityCredential(process.env.AZURE_CLIENT_ID ? { clientId: process.env.AZURE_CLIENT_ID } : undefined)
    : new DefaultAzureCredential(),
  // 本番は 20% だけ残す（取り込み量の課金を抑える）。開発は全部
  samplingRatio: process.env.APP_ENV === 'production' ? 0.2 : 1,
  instrumentationOptions: { postgreSql: { enabled: true }, redis: { enabled: false } },
});
stopAppInsightsOnSignal();

// --- 任意の処理を span にする（OpenTelemetry の API をそのまま使う。otelNodeSdk.ts の traced() も使える）---
const tracer = trace.getTracer('orders-api');
export async function settleOrders(ids: string[]) {
  return tracer.startActiveSpan('settle-orders', async (span) => {
    span.setAttribute('orders.count', ids.length); // 注文番号の一覧や個人情報は属性に入れない
    try {
      return ids.length;
    } finally {
      span.end();
    }
  });
}
