/**
 * 構造化ログ（JSON Lines）: 1 行 1 JSON で出し、リクエスト ID・利用者 ID などの文脈を自動で付ける。
 *
 * - レベル（debug / info / warn / error）と最小レベル。child() で固定の項目を足したロガーを作る
 * - AsyncLocalStorage でリクエストの文脈（requestId・traceId・userId）を保持し、関数に渡さなくても全ログに付く
 * - password・token・authorization・cookie などのキーは値を "[REDACTED]" に置き換える（入れ子・配列も）。キー名は追加できる
 * - Error は name / message / stack / cause に分解。循環参照・BigInt・長すぎる文字列でも落ちない
 * - 出力先は差し替え可能（既定は process.stdout）。CloudWatch・Cloud Logging・Datadog はこの 1 行 JSON をそのまま取り込める
 */

import { AsyncLocalStorage } from 'node:async_hooks';

export type Level = 'debug' | 'info' | 'warn' | 'error';
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const DEFAULT_REDACT = ['password', 'passwd', 'secret', 'token', 'accesstoken', 'refreshtoken', 'apikey', 'authorization', 'cookie', 'setcookie', 'creditcard', 'cardnumber', 'cvv', 'mynumber'];

export interface LoggerOptions {
  level?: Level;
  /** 全ログに付ける項目（service 名・バージョンなど） */
  base?: Record<string, unknown>;
  /** 値を隠すキー（大文字小文字・-_ を無視して比較）。既定の一覧に追加される */
  redactKeys?: string[];
  maxStringLength?: number;
  write?: (line: string) => void;
  now?: () => Date;
}

const context = new AsyncLocalStorage<Record<string, unknown>>();

/** リクエストの処理全体をこの中で動かすと、中のログすべてに fields が付く */
export function withLogContext<T>(fields: Record<string, unknown>, fn: () => T): T {
  return context.run({ ...(context.getStore() ?? {}), ...fields }, fn);
}

/** 処理の途中で文脈に項目を足す（認証後に userId を足すなど） */
export function addLogContext(fields: Record<string, unknown>): void {
  const store = context.getStore();
  if (store) Object.assign(store, fields);
}

const normKey = (k: string) => k.toLowerCase().replace(/[-_]/g, '');
// 一覧に無くても、末尾がこれらのキー（csrfToken・clientSecret・dbPassword など）は隠す
const SECRET_SUFFIX = /(token|secret|password|passwd|apikey)$/;
const isSecret = (k: string, redact: Set<string>) => {
  const n = normKey(k);
  return redact.has(n) || SECRET_SUFFIX.test(n);
};

export function sanitize(value: unknown, redact: Set<string>, maxLen = 4000, seen = new WeakSet<object>(), depth = 0): unknown {
  if (typeof value === 'string') return value.length > maxLen ? `${value.slice(0, maxLen)}…(${value.length - maxLen} more)` : value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  if (depth > 8) return '[Depth]';
  seen.add(value);
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    const out: Record<string, unknown> = { name: value.name, message: value.message, stack: value.stack?.split('\n').slice(0, 15).join('\n') };
    for (const [k, v] of Object.entries(value)) out[k] = isSecret(k, redact) ? '[REDACTED]' : sanitize(v, redact, maxLen, seen, depth + 1);
    if (value.cause !== undefined) out.cause = sanitize(value.cause, redact, maxLen, seen, depth + 1);
    return out;
  }
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => sanitize(v, redact, maxLen, seen, depth + 1));
  if (value instanceof Map) return sanitize(Object.fromEntries(value), redact, maxLen, seen, depth + 1);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = isSecret(k, redact) ? '[REDACTED]' : sanitize(v, redact, maxLen, seen, depth + 1);
  return out;
}

export interface Logger {
  debug(msg: string, fields?: Record<string, unknown>): void;
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, fields?: Record<string, unknown> | Error): void;
  child(fields: Record<string, unknown>): Logger;
  isEnabled(level: Level): boolean;
}

export function createLogger(opts: LoggerOptions = {}): Logger {
  const min = ORDER[opts.level ?? 'info'];
  const redact = new Set([...DEFAULT_REDACT, ...(opts.redactKeys ?? [])].map(normKey));
  const write = opts.write ?? ((line: string) => void process.stdout.write(`${line}\n`));
  const now = opts.now ?? (() => new Date());
  const make = (bound: Record<string, unknown>): Logger => {
    const log = (level: Level, msg: string, fields?: Record<string, unknown> | Error) => {
      if (ORDER[level] < min) return;
      const extra = fields instanceof Error ? { err: fields } : fields;
      // 予約項目（time・level・msg）は後から上書きされないよう最後に置く
      const entry = { ...opts.base, ...context.getStore(), ...bound, ...extra, time: now().toISOString(), level, msg };
      let line: string;
      try {
        line = JSON.stringify(sanitize(entry, redact, opts.maxStringLength));
      } catch {
        line = JSON.stringify({ time: entry.time, level, msg, logError: 'failed to serialize fields' });
      }
      write(line);
    };
    return {
      debug: (m, f) => log('debug', m, f),
      info: (m, f) => log('info', m, f),
      warn: (m, f) => log('warn', m, f),
      error: (m, f) => log('error', m, f),
      child: (f) => make({ ...bound, ...f }),
      isEnabled: (level) => ORDER[level] >= min,
    };
  };
  return make({});
}
