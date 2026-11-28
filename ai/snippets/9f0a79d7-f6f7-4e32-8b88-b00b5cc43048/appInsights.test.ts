import type { TokenCredential } from '@azure/identity';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Distro 本体は偽物にする（計装・送信をしない）。渡したオプションを確かめる。
const useAzureMonitor = vi.fn();
const shutdownAzureMonitor = vi.fn(async () => {});
vi.mock('@azure/monitor-opentelemetry', () => ({ useAzureMonitor, shutdownAzureMonitor }));
const { buildAzureMonitorOptions, isValidConnectionString, startAppInsights, stopAppInsights, stopAppInsightsOnSignal } = await import('./appInsights');

const CS = 'InstrumentationKey=00000000-0000-0000-0000-000000000000;IngestionEndpoint=https://japaneast-1.in.applicationinsights.azure.com/;LiveEndpoint=https://japaneast.livediagnostics.monitor.azure.com/';
const credential: TokenCredential = { getToken: async () => ({ token: 't', expiresOnTimestamp: Date.now() + 60_000 }) };

afterEach(async () => {
  await stopAppInsights();
  vi.clearAllMocks();
});

describe('isValidConnectionString', () => {
  it('InstrumentationKey（GUID）と https の IngestionEndpoint があれば正しい', () => {
    expect(isValidConnectionString(CS)).toBe(true);
    expect(isValidConnectionString('instrumentationkey=00000000-0000-0000-0000-000000000000;ingestionendpoint=https://x/')).toBe(true);
    expect(isValidConnectionString('InstrumentationKey=abc;IngestionEndpoint=https://x/')).toBe(false);
    expect(isValidConnectionString('InstrumentationKey=00000000-0000-0000-0000-000000000000')).toBe(false);
    expect(isValidConnectionString(undefined)).toBe(false);
  });
});

describe('buildAzureMonitorOptions', () => {
  it('接続文字列は環境変数から読み、ロール名などを resource に入れる', () => {
    const o = buildAzureMonitorOptions({ roleName: 'orders-api', namespace: 'shop', roleInstance: 'i-1', serviceVersion: '1.2.0', environment: 'production' }, { APPLICATIONINSIGHTS_CONNECTION_STRING: CS });
    expect(o.azureMonitorExporterOptions).toEqual({ connectionString: CS });
    expect(o.resource?.attributes).toEqual({
      'service.name': 'orders-api', 'service.namespace': 'shop', 'service.instance.id': 'i-1', 'service.version': '1.2.0', 'deployment.environment.name': 'production',
    });
    expect(o.enableLiveMetrics).toBe(true);
    expect(o.samplingRatio).toBeUndefined(); // Distro の既定（毎秒 5 トレース）に任せる
  });
  it('マネージド ID の credential を exporter に渡す', () => {
    const o = buildAzureMonitorOptions({ roleName: 'web', credential, connectionString: CS }, {});
    expect(o.azureMonitorExporterOptions?.credential).toBe(credential);
  });
  it('samplingRatio を指定すると tracesPerSecond を 0 にして割合を効かせる', () => {
    expect(buildAzureMonitorOptions({ roleName: 'web', samplingRatio: 0.2, connectionString: CS }, {})).toMatchObject({ samplingRatio: 0.2, tracesPerSecond: 0 });
    expect(buildAzureMonitorOptions({ roleName: 'web', tracesPerSecond: 2, connectionString: CS }, {})).toMatchObject({ tracesPerSecond: 2 });
    expect(buildAzureMonitorOptions({ roleName: 'web', samplingRatio: 0, connectionString: CS }, {})).toMatchObject({ samplingRatio: 0, tracesPerSecond: 0 });
  });
  it('不正な値はエラー（接続文字列・ロール名・割合の範囲・両方の指定）', () => {
    expect(() => buildAzureMonitorOptions({ roleName: 'web' }, {})).toThrow(/APPLICATIONINSIGHTS_CONNECTION_STRING/);
    expect(() => buildAzureMonitorOptions({ roleName: ' ', connectionString: CS }, {})).toThrow(/roleName/);
    expect(() => buildAzureMonitorOptions({ roleName: 'web', samplingRatio: 1.5, connectionString: CS }, {})).toThrow(/0〜1/);
    expect(() => buildAzureMonitorOptions({ roleName: 'web', samplingRatio: 0.5, tracesPerSecond: 5, connectionString: CS }, {})).toThrow(/同時/);
  });
  it('version と environment は環境変数からも取る', () => {
    const o = buildAzureMonitorOptions({ roleName: 'web', connectionString: CS }, { APP_VERSION: '9.9.9', APP_ENV: 'staging', NODE_ENV: 'production' });
    expect(o.resource?.attributes).toMatchObject({ 'service.version': '9.9.9', 'deployment.environment.name': 'staging' });
  });
});

describe('startAppInsights / stopAppInsights', () => {
  it('1 回だけ開始し、2 回目は何もしない（二重初期化の防止）', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(startAppInsights({ roleName: 'web' }, { APPLICATIONINSIGHTS_CONNECTION_STRING: CS })).toEqual({ started: true });
    expect(startAppInsights({ roleName: 'worker' }, { APPLICATIONINSIGHTS_CONNECTION_STRING: CS })).toEqual({ started: false, reason: 'already-started' });
    expect(useAzureMonitor).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalled();
  });
  it('接続文字列がなければ、開発では何もせず、本番（または required）では例外', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    expect(startAppInsights({ roleName: 'web' }, { NODE_ENV: 'development' })).toEqual({ started: false, reason: 'no-connection-string' });
    expect(() => startAppInsights({ roleName: 'web' }, { NODE_ENV: 'production' })).toThrow(/未設定/);
    expect(() => startAppInsights({ roleName: 'web', required: true }, {})).toThrow(/未設定/);
    expect(useAzureMonitor).not.toHaveBeenCalled();
  });
  it('stop は開始していたときだけ shutdownAzureMonitor を呼び、また開始できる', async () => {
    await stopAppInsights();
    expect(shutdownAzureMonitor).not.toHaveBeenCalled();
    startAppInsights({ roleName: 'web' }, { APPLICATIONINSIGHTS_CONNECTION_STRING: CS });
    await stopAppInsights();
    expect(shutdownAzureMonitor).toHaveBeenCalledTimes(1);
    expect(startAppInsights({ roleName: 'web' }, { APPLICATIONINSIGHTS_CONNECTION_STRING: CS })).toEqual({ started: true });
  });
  it('SIGTERM で送り残しを送ってから exit(0) する', async () => {
    const handlers = new Map<string, () => void>();
    const proc = { once: vi.fn((s: string, h: () => void) => handlers.set(s, h)), exit: vi.fn() };
    startAppInsights({ roleName: 'web' }, { APPLICATIONINSIGHTS_CONNECTION_STRING: CS });
    stopAppInsightsOnSignal(proc as never);
    handlers.get('SIGTERM')!();
    await vi.waitFor(() => expect(proc.exit).toHaveBeenCalledWith(0));
    expect(shutdownAzureMonitor).toHaveBeenCalledTimes(1);
  });
});
