import { SpanStatusCode, context, trace } from '@opentelemetry/api';
import { node, tracing } from '@opentelemetry/sdk-node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildNodeSdkConfig, otelResourceAttributes, shutdownOtel, shutdownOtelOnSignal, startOtel, traced } from './otelNodeSdk';

// グローバルの TracerProvider を、メモリに貯めるエクスポーターに差し替える（ネットワークに出ない）
const exporter = new tracing.InMemorySpanExporter();
let provider: InstanceType<typeof node.NodeTracerProvider>;
beforeAll(() => {
  provider = new node.NodeTracerProvider({ spanProcessors: [new tracing.SimpleSpanProcessor(exporter)] });
  provider.register(); // コンテキスト マネージャー（AsyncLocalStorage）も登録され、親子関係が付く
});
afterEach(() => exporter.reset());
afterAll(async () => {
  await provider.shutdown();
  trace.disable();
  context.disable();
});

const spans = () => exporter.getFinishedSpans();

describe('traced', () => {
  it('同期の処理を span で包み、OK で終える', () => {
    expect(traced('sync-work', () => 42, { attributes: { 'job.kind': 'sync' } })).toBe(42);
    expect(spans()).toHaveLength(1);
    expect(spans()[0]).toMatchObject({ name: 'sync-work', status: { code: SpanStatusCode.OK }, attributes: { 'job.kind': 'sync' } });
  });
  it('非同期の処理は Promise が終わってから span を閉じ、戻り値から属性を足す', async () => {
    const r = await traced('async-work', async () => {
      await new Promise((ok) => setTimeout(ok, 5));
      return [1, 2, 3];
    }, { resultAttributes: (v) => ({ 'items.count': (v as number[]).length }) });
    expect(r).toEqual([1, 2, 3]);
    expect(spans()[0]).toMatchObject({ name: 'async-work', attributes: { 'items.count': 3 }, status: { code: SpanStatusCode.OK } });
    const [s] = spans();
    const ms = (s!.endTime[0] - s!.startTime[0]) * 1000 + (s!.endTime[1] - s!.startTime[1]) / 1e6;
    expect(ms).toBeGreaterThanOrEqual(4);
  });
  it('例外は span に記録して ERROR にし、そのまま投げ直す（同期・非同期）', async () => {
    expect(() => traced('sync-fail', () => { throw new Error('壊れた'); })).toThrow('壊れた');
    await expect(traced('async-fail', async () => { throw new TypeError('非同期で壊れた'); })).rejects.toThrow(TypeError);
    const [a, b] = spans();
    expect(a).toMatchObject({ name: 'sync-fail', status: { code: SpanStatusCode.ERROR, message: '壊れた' } });
    expect(a!.events[0]).toMatchObject({ name: 'exception', attributes: { 'exception.message': '壊れた', 'exception.type': 'Error' } });
    expect(b).toMatchObject({ name: 'async-fail', status: { code: SpanStatusCode.ERROR, message: '非同期で壊れた' } });
  });
  it('Error でない値を投げても記録する', async () => {
    await expect(traced('odd-fail', async () => { throw 'oops'; })).rejects.toBe('oops');
    expect(spans()[0]).toMatchObject({ status: { code: SpanStatusCode.ERROR, message: 'oops' } });
  });
  it('入れ子の traced は親子になる（startActiveSpan）', async () => {
    await traced('parent', async () => {
      await traced('child', async () => 'x');
    });
    const child = spans().find((s) => s.name === 'child')!;
    const parent = spans().find((s) => s.name === 'parent')!;
    expect(child.parentSpanContext?.spanId).toBe(parent.spanContext().spanId);
    expect(child.spanContext().traceId).toBe(parent.spanContext().traceId);
  });
  it('fn に span が渡り、属性・イベントを足せる。tracer を差し替えられる', () => {
    traced('with-span', (span) => {
      span.setAttribute('custom', 'yes');
      span.addEvent('step-1');
    }, { tracer: provider.getTracer('custom-lib') });
    expect(spans()[0]).toMatchObject({ attributes: { custom: 'yes' }, events: [{ name: 'step-1' }] });
    expect(spans()[0]!.instrumentationScope.name).toBe('custom-lib');
  });
});

describe('resource と SDK の設定', () => {
  it('service.name・version・environment・namespace を入れる（環境変数からも）', () => {
    expect(otelResourceAttributes({ serviceName: 'api', serviceVersion: '1.0.0', environment: 'production', namespace: 'shop' }, {})).toEqual({
      'service.name': 'api', 'service.version': '1.0.0', 'deployment.environment.name': 'production', 'service.namespace': 'shop',
    });
    expect(otelResourceAttributes({ serviceName: 'api' }, { APP_VERSION: '2.0.0', NODE_ENV: 'development' })).toEqual({
      'service.name': 'api', 'service.version': '2.0.0', 'deployment.environment.name': 'development',
    });
    expect(() => otelResourceAttributes({ serviceName: '' }, {})).toThrow(/serviceName/);
  });
  it('既定はトレースだけ（メトリック・ログのプロバイダーを作らない）。不正な送り先はエラー', () => {
    const c = buildNodeSdkConfig({ serviceName: 'api', tracesEndpoint: 'https://collector:4318/v1/traces' }, {});
    expect(c).toMatchObject({ metricReaders: [], logRecordProcessors: [], instrumentations: [] });
    expect(c.resource?.attributes['service.name']).toBe('api');
    expect(buildNodeSdkConfig({ serviceName: 'api', tracesOnly: false }, {})).not.toHaveProperty('metricReaders');
    expect(() => buildNodeSdkConfig({ serviceName: 'api', tracesEndpoint: 'collector:4318' }, {})).toThrow(/tracesEndpoint/);
  });
});

describe('startOtel / shutdownOtel', () => {
  it('1 回だけ開始し、shutdown で送り切る。SIGTERM で exit(0)', async () => {
    const memory = new tracing.InMemorySpanExporter();
    const shutdownSpy = vi.spyOn(memory, 'shutdown');
    // NodeSDK はグローバルの TracerProvider を登録しようとするが、すでに登録済み（上の provider）なので差し替わらない。ここでは開始・停止の流れだけを見る
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const sdk = startOtel({ serviceName: 'api', traceExporter: memory }, {});
    expect(startOtel({ serviceName: 'other' }, {})).toBe(sdk);
    const handlers = new Map<string, () => void>();
    const proc = { once: vi.fn((s: string, h: () => void) => handlers.set(s, h)), exit: vi.fn() };
    shutdownOtelOnSignal(proc as never);
    handlers.get('SIGTERM')!();
    await vi.waitFor(() => expect(proc.exit).toHaveBeenCalledWith(0));
    expect(shutdownSpy).toHaveBeenCalled();
    await shutdownOtel(); // 2 回目は何もしない
  });
});
