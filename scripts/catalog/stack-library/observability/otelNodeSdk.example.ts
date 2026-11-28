/**
 * OpenTelemetry の組み込み例。
 *
 * ■ 一般の Node.js サーバー（Express など）: telemetry.ts を作り、最初に読み込む
 *     node --import ./dist/telemetry.js ./dist/server.js
 *   環境変数:
 *     OTEL_EXPORTER_OTLP_ENDPOINT=https://otel-collector.internal:4318（/v1/traces は SDK が足す）
 *     OTEL_EXPORTER_OTLP_HEADERS=x-api-key=...（送り先が要求するとき。値はシークレットから）
 *     OTEL_TRACES_SAMPLER=parentbased_traceidratio、OTEL_TRACES_SAMPLER_ARG=0.1（本番で 10% だけ残す）
 *   計装は必要なものだけ入れる（npm install @opentelemetry/instrumentation-http @opentelemetry/instrumentation-express など）。
 *
 * ■ Next.js: instrumentation.ts で @vercel/otel の registerOTel を使う（Node.js と Edge の両方で動き、Next.js の span と合う）
 *     import { registerOTel } from '@vercel/otel'
 *     export function register() {
 *       registerOTel({ serviceName: 'web', attributes: { 'deployment.environment.name': process.env.APP_ENV ?? 'development' } })
 *     }
 *   送り先は同じく OTEL_EXPORTER_OTLP_ENDPOINT。Vercel 上では Vercel の連携（OTel Collector）にも送れる。
 */
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { registerOTel } from '@vercel/otel';
import { shutdownOtelOnSignal, startOtel, traced } from './otelNodeSdk';

// --- telemetry.ts（一般の Node.js サーバー）---
export function setupTelemetry() {
  startOtel({
    serviceName: 'orders-api',
    namespace: 'shop',
    // ヘルスチェックはトレースしない（件数と費用を抑える）
    instrumentations: [new HttpInstrumentation({ ignoreIncomingRequestHook: (req) => req.url === '/healthz' })],
  });
  shutdownOtelOnSignal();
}

// --- 任意の処理を span にする ---
export async function chargeOrder(orderId: string, amountYen: number) {
  return traced(
    'charge-order',
    async (span) => {
      span.setAttribute('order.amount_yen', amountYen); // 金額は可。カード番号・メールは入れない
      span.addEvent('payment.requested');
      const res = await fetch('https://payments.example.com/charges', { method: 'POST', body: JSON.stringify({ orderId, amountYen }), signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`決済 API が ${res.status} を返しました`); // span に例外が記録され、status が ERROR になる
      return (await res.json()) as { chargeId: string };
    },
    { attributes: { 'order.id': orderId }, resultAttributes: (r) => ({ 'charge.created': Boolean((r as { chargeId?: string }).chargeId) }) },
  );
}

// --- instrumentation.ts（Next.js）---
export function register() {
  registerOTel({
    serviceName: 'web',
    attributes: { 'deployment.environment.name': process.env.APP_ENV ?? 'development', 'service.version': process.env.APP_VERSION ?? 'dev' },
  });
}
