/**
 * 一般の Node.js サーバー（Express / Fastify / Hono on Node / バッチ）に OpenTelemetry を入れる（@opentelemetry/sdk-node + OTLP HTTP）。
 * - resource: service.name・service.version・deployment.environment.name（と service.namespace）。
 * - 送り先: OTLP/HTTP（protobuf ではなく JSON。Collector・Grafana Tempo・Honeycomb・Datadog Agent など）。
 *   既定は OTEL_EXPORTER_OTLP_TRACES_ENDPOINT / OTEL_EXPORTER_OTLP_ENDPOINT（+ /v1/traces）と OTEL_EXPORTER_OTLP_HEADERS を SDK が読む。
 * - SIGTERM / SIGINT で shutdown（バッファのスパンを送り切る）。
 * - traced(): 任意の処理を span で包む（属性・例外の記録・status・同期 / 非同期の両方）。
 * 注意:
 *   - 起動の最初に読み込む（node --import ./telemetry.js server.js）。計装は、対象のモジュールが読み込まれる前に登録されている必要がある。
 *   - 計装（instrumentations）は自分で渡す（@opentelemetry/auto-instrumentations-node は重いので、必要なものだけ選ぶのがよい）。
 *   - 既定ではトレースだけ送る（tracesOnly）。メトリック・ログも OTLP で送るなら tracesOnly: false にし、OTEL_METRICS_EXPORTER などで決める。
 *   - OTEL_SDK_DISABLED=true で無効になる。Application Insights の Distro（appInsights.ts）と同時に使わない。
 *   - 既存の OpenTelemetry Collector の設定（otel-collector.yaml）は受け手の設定で、これはアプリ側の送り手。
 */
import { SpanStatusCode, trace, type Attributes, type Span, type SpanOptions, type Tracer } from '@opentelemetry/api';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { NodeSDK, resources, type NodeSDKConfiguration } from '@opentelemetry/sdk-node';

type Env = Record<string, string | undefined>;

export interface OtelOptions {
  serviceName: string;
  serviceVersion?: string;
  /** production / staging など。既定は APP_ENV か NODE_ENV。 */
  environment?: string;
  namespace?: string;
  /** トレースの送り先（https://collector:4318/v1/traces）。省略時は OTEL_EXPORTER_OTLP_* を SDK が読む。 */
  tracesEndpoint?: string;
  /** 送信時のヘッダー（API キーなど。値は環境変数から渡す）。省略時は OTEL_EXPORTER_OTLP_HEADERS。 */
  headers?: Record<string, string>;
  /** 1 回の送信のタイムアウト（ミリ秒、既定 10000）。 */
  exportTimeoutMs?: number;
  instrumentations?: NodeSDKConfiguration['instrumentations'];
  /** トレースだけ送る（メトリック・ログのプロバイダーを作らない）。既定 true。 */
  tracesOnly?: boolean;
  /** テスト用: エクスポーターを差し替える。 */
  traceExporter?: NodeSDKConfiguration['traceExporter'];
}

/** resource の属性を作る。 */
export function otelResourceAttributes(o: OtelOptions, env: Env = process.env): Record<string, string> {
  if (!o.serviceName.trim()) throw new Error('serviceName を指定してください');
  const attrs: Record<string, string> = { 'service.name': o.serviceName };
  const version = o.serviceVersion ?? env.APP_VERSION ?? env.npm_package_version;
  if (version) attrs['service.version'] = version;
  const environment = o.environment ?? env.APP_ENV ?? env.NODE_ENV;
  if (environment) attrs['deployment.environment.name'] = environment;
  if (o.namespace) attrs['service.namespace'] = o.namespace;
  return attrs;
}

/** NodeSDK に渡す設定を作る（テストできるように切り離す）。 */
export function buildNodeSdkConfig(o: OtelOptions, env: Env = process.env): Partial<NodeSDKConfiguration> {
  if (o.tracesEndpoint && !/^https?:\/\/[^/]+/.test(o.tracesEndpoint)) throw new Error(`tracesEndpoint の形式が不正です: ${o.tracesEndpoint}`);
  const tracesOnly = o.tracesOnly ?? true;
  return {
    resource: resources.resourceFromAttributes(otelResourceAttributes(o, env)),
    traceExporter:
      o.traceExporter ??
      new OTLPTraceExporter({
        ...(o.tracesEndpoint && { url: o.tracesEndpoint }),
        ...(o.headers && { headers: o.headers }),
        timeoutMillis: o.exportTimeoutMs ?? 10_000,
      }),
    instrumentations: o.instrumentations ?? [],
    ...(tracesOnly && { metricReaders: [], logRecordProcessors: [] }),
  };
}

const STARTED = Symbol.for('app.otelNodeSdk.started');
const g = globalThis as unknown as Record<symbol, NodeSDK | undefined>;

/** SDK を開始する（プロセスで 1 回だけ。2 回目は最初の SDK を返す）。 */
export function startOtel(o: OtelOptions, env: Env = process.env): NodeSDK {
  const current = g[STARTED];
  if (current) return current;
  const sdk = new NodeSDK(buildNodeSdkConfig(o, env));
  sdk.start();
  g[STARTED] = sdk;
  return sdk;
}

/** 送り残しを送って止める。開始していなければ何もしない。 */
export async function shutdownOtel(): Promise<void> {
  const sdk = g[STARTED];
  if (!sdk) return;
  g[STARTED] = undefined;
  await sdk.shutdown();
}

/**
 * SIGTERM / SIGINT で shutdown してから終了する。timeoutMs を過ぎたら送り残しがあっても終了する（Collector が落ちているとき止まらないように）。
 * サーバーの close など既存の停止処理があるなら、そちらの最後で shutdownOtel() を呼ぶ方がよい。
 */
export function shutdownOtelOnSignal(proc: Pick<NodeJS.Process, 'once' | 'exit'> = process, timeoutMs = 5000): void {
  const handler = (signal: string) => {
    const timer = setTimeout(() => proc.exit(1), timeoutMs);
    void shutdownOtel()
      .catch((e: unknown) => console.error('[otel] shutdown に失敗', { signal, error: e instanceof Error ? e.message : String(e) }))
      .finally(() => {
        clearTimeout(timer);
        proc.exit(0);
      });
  };
  proc.once('SIGTERM', () => handler('SIGTERM'));
  proc.once('SIGINT', () => handler('SIGINT'));
}

export interface TracedOptions extends SpanOptions {
  /** 既定は trace.getTracer('app')（グローバルの TracerProvider）。 */
  tracer?: Tracer;
  /** 戻り値から属性を足す（件数など。個人情報は入れない）。 */
  resultAttributes?: (result: unknown) => Attributes;
}

/**
 * fn を span で包んで実行する。例外は span に記録して status を ERROR にし、そのまま投げ直す。
 * fn の中で作った span・外部呼び出しの span はこの span の子になる（startActiveSpan）。
 */
export function traced<T>(name: string, fn: (span: Span) => T, o: TracedOptions = {}): T {
  const { tracer = trace.getTracer('app'), resultAttributes, ...spanOptions } = o;
  return tracer.startActiveSpan(name, spanOptions, (span) => {
    const fail = (e: unknown) => {
      span.recordException(e instanceof Error ? e : String(e));
      span.setStatus({ code: SpanStatusCode.ERROR, message: e instanceof Error ? e.message : String(e) });
      span.end();
    };
    const ok = (r: unknown) => {
      if (resultAttributes) span.setAttributes(resultAttributes(r));
      span.setStatus({ code: SpanStatusCode.OK });
      span.end();
    };
    let result: T;
    try {
      result = fn(span);
    } catch (e) {
      fail(e);
      throw e;
    }
    if (result instanceof Promise) {
      return result.then(
        (r) => {
          ok(r);
          return r;
        },
        (e: unknown) => {
          fail(e);
          throw e;
        },
      ) as T;
    }
    ok(result);
    return result;
  });
}
