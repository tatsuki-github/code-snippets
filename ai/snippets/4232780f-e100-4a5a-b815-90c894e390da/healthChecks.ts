/**
 * ヘルスチェック（liveness / readiness）: ロードバランサー・Kubernetes・監視から呼ばれる /healthz と /readyz を作る。
 *
 * - liveness: プロセスが応答できるかだけを返す（DB 障害で再起動ループにならないよう、依存先は見ない）
 * - readiness: DB・キャッシュ・外部 API を並列に確認し、critical な依存が 1 つでも落ちていれば 503（振り分けから外す）。
 *   critical でない依存の障害は degraded として 200 のまま返す
 * - 各確認には timeoutMs。結果は cacheMs だけ使い回す（監視の高頻度アクセスで DB に負荷をかけない）。同時の確認は 1 回にまとめる
 * - 停止処理の開始後（markShuttingDown）は readiness を 503 にして、新しいリクエストが来ないようにする
 * - 応答に例外の詳細（接続文字列など）を出さない。detail は確認関数が返した安全な文字列だけ
 */

export type CheckStatus = 'pass' | 'fail' | 'warn';

export interface HealthCheck {
  name: string;
  /** 落ちていたら readiness を 503 にする依存か（既定 true） */
  critical?: boolean;
  timeoutMs?: number;
  /** 例外かタイムアウトで fail。{ status: 'warn', detail } を返すと警告（遅い・残り容量が少ない など） */
  check: (signal: AbortSignal) => Promise<void | { status?: CheckStatus; detail?: string }>;
}

export interface CheckResult {
  name: string;
  status: CheckStatus;
  critical: boolean;
  durationMs: number;
  detail?: string;
}

export interface ReadinessReport {
  status: 'ok' | 'degraded' | 'unavailable';
  httpStatus: 200 | 503;
  checkedAt: string;
  checks: CheckResult[];
}

export function createHealth(checks: HealthCheck[], { cacheMs = 2000, defaultTimeoutMs = 2000, now = Date.now, version }: { cacheMs?: number; defaultTimeoutMs?: number; now?: () => number; version?: string } = {}) {
  const names = new Set<string>();
  for (const c of checks) {
    if (names.has(c.name)) throw new Error(`duplicate health check: ${c.name}`);
    names.add(c.name);
  }
  let shuttingDown = false;
  let cached: { at: number; report: ReadinessReport } | null = null;
  let running: Promise<ReadinessReport> | null = null;

  const runOne = async (c: HealthCheck): Promise<CheckResult> => {
    const started = now();
    const timeout = c.timeoutMs ?? defaultTimeoutMs;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const critical = c.critical ?? true;
    try {
      const out = await Promise.race([
        Promise.resolve().then(() => c.check(ctrl.signal)),
        new Promise<never>((_, reject) => (timer = setTimeout(() => {
          ctrl.abort();
          reject(new Error(`timeout after ${timeout}ms`));
        }, timeout))),
      ]);
      const status = out && out.status ? out.status : 'pass';
      return { name: c.name, status, critical, durationMs: now() - started, ...(out && out.detail ? { detail: out.detail } : {}) };
    } catch (e) {
      const timedOut = e instanceof Error && e.message.startsWith('timeout after');
      return { name: c.name, status: 'fail', critical, durationMs: now() - started, detail: timedOut ? (e as Error).message : 'check failed' };
    } finally {
      clearTimeout(timer);
    }
  };

  const evaluate = async (): Promise<ReadinessReport> => {
    const results = await Promise.all(checks.map(runOne));
    const criticalDown = results.some((r) => r.critical && r.status === 'fail');
    const degraded = results.some((r) => r.status !== 'pass');
    return {
      status: shuttingDown || criticalDown ? 'unavailable' : degraded ? 'degraded' : 'ok',
      httpStatus: shuttingDown || criticalDown ? 503 : 200,
      checkedAt: new Date(now()).toISOString(),
      checks: results,
    };
  };

  return {
    /** /healthz: プロセスが動いていれば 200（依存先は見ない） */
    liveness: () => ({ status: 'ok' as const, httpStatus: 200 as const, ...(version ? { version } : {}) }),
    /** /readyz: 依存先を確認する（cacheMs の間は前回の結果） */
    async readiness(): Promise<ReadinessReport> {
      if (shuttingDown) return { status: 'unavailable', httpStatus: 503, checkedAt: new Date(now()).toISOString(), checks: cached?.report.checks ?? [] };
      if (cached && now() - cached.at < cacheMs) return cached.report;
      if (!running)
        running = evaluate()
          .then((report) => {
            cached = { at: now(), report };
            return report;
          })
          .finally(() => (running = null));
      return running;
    },
    markShuttingDown() {
      shuttingDown = true;
    },
    /** fetch ハンドラー用: /healthz と /readyz に応答する（それ以外は null） */
    async handle(req: Request): Promise<Response | null> {
      const path = new URL(req.url).pathname;
      const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
      if (path === '/healthz' || path === '/livez') return new Response(JSON.stringify(this.liveness()), { status: 200, headers });
      if (path === '/readyz') {
        const r = await this.readiness();
        return new Response(JSON.stringify(r), { status: r.httpStatus, headers });
      }
      return null;
    },
  };
}
