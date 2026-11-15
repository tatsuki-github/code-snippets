import { randomBytes } from 'node:crypto';
import { appendFile, mkdir, open, readFile, readdir, rename, rm, stat, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

// ================================================================ 設定の階層（既定値 < 設定ファイル < 環境変数 < コマンドライン）
export type OptionType = 'string' | 'number' | 'boolean' | 'string[]';
export interface OptionSpec {
  type: OptionType;
  default?: string | number | boolean | string[];
  /** 対応する環境変数名。 */
  env?: string;
  /** 対応するコマンドラインのフラグ名（先頭の -- は不要）。省略すると設定のキーをそのまま使う。 */
  flag?: string;
  choices?: readonly string[];
  min?: number;
  max?: number;
}
export type ConfigSchema = Record<string, OptionSpec>;
export type ConfigValue = string | number | boolean | string[];
export interface LoadedConfig {
  values: Record<string, ConfigValue | undefined>;
  /** どこから来た値か（default / file:パス / env:名前 / flag:--名前）。 */
  sources: Record<string, string>;
  /** フラグではない引数（サブコマンド・ファイル名など）。`--` 以降はすべてここに入る。 */
  positionals: string[];
}
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const TRUE = /^(1|true|yes|on)$/i;
const FALSE = /^(0|false|no|off)$/i;

const coerce = (key: string, spec: OptionSpec, raw: unknown, source: string): ConfigValue => {
  const fail = (why: string): never => {
    throw new ConfigError(`${key}: ${why}（${source}）`);
  };
  let v: ConfigValue;
  switch (spec.type) {
    case 'string':
      if (typeof raw !== 'string') return fail('文字列で指定してください');
      v = raw;
      break;
    case 'number': {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
      if (!Number.isFinite(n)) return fail(`数値で指定してください（値: ${JSON.stringify(raw)}）`);
      if (spec.min !== undefined && n < spec.min) return fail(`${spec.min} 以上にしてください`);
      if (spec.max !== undefined && n > spec.max) return fail(`${spec.max} 以下にしてください`);
      v = n;
      break;
    }
    case 'boolean':
      if (typeof raw === 'boolean') v = raw;
      else if (typeof raw === 'string' && TRUE.test(raw)) v = true;
      else if (typeof raw === 'string' && FALSE.test(raw)) v = false;
      else return fail(`true / false で指定してください（値: ${JSON.stringify(raw)}）`);
      break;
    case 'string[]':
      if (typeof raw === 'string') v = raw.split(',').map((s) => s.trim()).filter(Boolean);
      else if (Array.isArray(raw) && raw.every((x) => typeof x === 'string')) v = raw as string[];
      else return fail('文字列の配列で指定してください');
      break;
  }
  if (spec.choices && spec.type !== 'number' && spec.type !== 'boolean') {
    const list = Array.isArray(v) ? v : [String(v)];
    const bad = list.find((x) => !spec.choices!.includes(x));
    if (bad !== undefined) return fail(`次のいずれかにしてください: ${spec.choices.join(' / ')}（値: ${bad}）`);
  }
  return v;
};

export interface LoadConfigOptions {
  schema: ConfigSchema;
  /** 設定ファイル（JSON）。後ろのものが優先。存在しなくてもよい（壊れていたらエラー）。 */
  files?: string[];
  env?: Record<string, string | undefined>;
  argv?: string[];
  /** 未知のフラグ・設定ファイルの未知のキーをエラーにする（既定 true）。 */
  strict?: boolean;
}
/** 設定を階層的に読み込む。型・範囲・選択肢を検証し、各値の出どころ（sources）を返す。 */
export const loadLayeredConfig = async ({ schema, files = [], env = process.env, argv = [], strict = true }: LoadConfigOptions): Promise<LoadedConfig> => {
  const values: Record<string, ConfigValue | undefined> = Object.create(null);
  const sources: Record<string, string> = Object.create(null);
  const keys = Object.keys(schema);
  for (const k of keys) {
    if (BAD_KEYS.has(k)) throw new ConfigError(`使えないキー名です: ${k}`);
    const d = schema[k]!.default;
    if (d !== undefined) {
      values[k] = d;
      sources[k] = 'default';
    }
  }
  for (const file of files) {
    let text: string;
    try {
      text = await readFile(file, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw new ConfigError(`設定ファイルを読めません: ${file}（${(e as Error).message}）`);
    }
    let json: unknown;
    try {
      json = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch (e) {
      throw new ConfigError(`設定ファイルの JSON が壊れています: ${file}（${(e as Error).message}）`);
    }
    if (json === null || typeof json !== 'object' || Array.isArray(json)) throw new ConfigError(`設定ファイルはオブジェクトで書いてください: ${file}`);
    for (const [k, raw] of Object.entries(json)) {
      if (BAD_KEYS.has(k)) continue; // プロトタイプ汚染の防止
      if (!keys.includes(k)) {
        if (strict) throw new ConfigError(`未知の設定です: ${k}（${file}）`);
        continue;
      }
      values[k] = coerce(k, schema[k]!, raw, `file:${file}`);
      sources[k] = `file:${file}`;
    }
  }
  for (const k of keys) {
    const name = schema[k]!.env;
    const raw = name ? env[name] : undefined;
    if (raw !== undefined && raw !== '') {
      values[k] = coerce(k, schema[k]!, raw, `env:${name}`);
      sources[k] = `env:${name}`;
    }
  }
  const flagToKey = new Map(keys.map((k) => [schema[k]!.flag ?? k, k]));
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (!arg.startsWith('--') || arg === '--') {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    let name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    let inline = eq === -1 ? undefined : arg.slice(eq + 1);
    let negated = false;
    if (!flagToKey.has(name) && name.startsWith('no-') && flagToKey.has(name.slice(3)) && schema[flagToKey.get(name.slice(3))!]!.type === 'boolean') {
      name = name.slice(3);
      negated = true;
    }
    const key = flagToKey.get(name);
    if (key === undefined) {
      if (strict) throw new ConfigError(`未知のオプションです: --${name}`);
      continue;
    }
    const spec = schema[key]!;
    const source = `flag:--${name}`;
    if (spec.type === 'boolean') {
      if (negated && inline !== undefined) throw new ConfigError(`--no-${name} に値は付けられません`);
      values[key] = negated ? false : coerce(key, spec, inline ?? true, source);
    } else {
      if (inline === undefined) {
        const next = argv[i + 1];
        if (next === undefined) throw new ConfigError(`--${name} に値がありません`);
        inline = next;
        i++;
      }
      if (spec.type === 'string[]') {
        const prev = sources[key] === source && Array.isArray(values[key]) ? (values[key] as string[]) : [];
        values[key] = [...prev, ...(coerce(key, spec, inline, source) as string[])];
      } else values[key] = coerce(key, spec, inline, source);
    }
    sources[key] = source;
  }
  return { values, sources, positionals };
};

/** OS ごとの設定・データ・ログの置き場所（XDG / Application Support / AppData）。 */
export const appDirs = (appName: string, { platform = process.platform, env = process.env, home = homedir() }: { platform?: NodeJS.Platform; env?: Record<string, string | undefined>; home?: string } = {}) => {
  if (!/^[A-Za-z0-9][A-Za-z0-9._ -]*$/.test(appName) || appName.includes('..')) throw new Error(`アプリ名に使えない文字があります: ${JSON.stringify(appName)}`);
  if (platform === 'win32') {
    const roaming = env.APPDATA || join(home, 'AppData', 'Roaming');
    const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local');
    return { config: join(roaming, appName), data: join(local, appName), logs: join(local, appName, 'logs'), cache: join(local, appName, 'cache') };
  }
  if (platform === 'darwin') {
    const lib = join(home, 'Library');
    return { config: join(lib, 'Application Support', appName), data: join(lib, 'Application Support', appName), logs: join(lib, 'Logs', appName), cache: join(lib, 'Caches', appName) };
  }
  const xdg = (name: string, fallback: string) => (env[name] && env[name]!.startsWith('/') ? env[name]! : join(home, fallback));
  return { config: join(xdg('XDG_CONFIG_HOME', '.config'), appName), data: join(xdg('XDG_DATA_HOME', '.local/share'), appName), logs: join(xdg('XDG_STATE_HOME', '.local/state'), appName, 'logs'), cache: join(xdg('XDG_CACHE_HOME', '.cache'), appName) };
};

// ================================================================ 設定の保存（版つき・移行・原子的な書き込み・壊れたファイルの退避）
export interface SettingsStoreOptions<T> {
  path: string;
  /** アプリが扱う設定の版（1 以上の整数）。 */
  version: number;
  defaults: T;
  /** migrations[n] は「版 n の data → 版 n+1 の data」。 */
  migrations?: Record<number, (old: any) => any>;
  /** 読み込んだ値が正しいか。正しくなければエラーの文字列を返す。 */
  validate?: (value: T) => string | null;
  now?: () => number;
}
export interface SettingsStore<T> {
  load(): Promise<{ value: T; warnings: string[] }>;
  save(value: T): Promise<void>;
  update(fn: (current: T) => T): Promise<T>;
}
export const atomicWriteFile = async (path: string, data: string, mode = 0o600): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  const fh = await open(tmp, 'wx', mode);
  try {
    await fh.writeFile(data, 'utf8');
    await fh.sync(); // 電源断でも「空のファイルに置き換わる」ことがないように
  } catch (e) {
    await fh.close().catch(() => {});
    await unlink(tmp).catch(() => {});
    throw e;
  }
  await fh.close();
  try {
    await rename(tmp, path);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
};
export const createSettingsStore = <T extends object>(o: SettingsStoreOptions<T>): SettingsStore<T> => {
  if (!Number.isInteger(o.version) || o.version < 1) throw new Error('version は 1 以上の整数にしてください');
  const now = o.now ?? Date.now;
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <R>(fn: () => Promise<R>): Promise<R> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => {});
    return run;
  };
  const clone = (v: T): T => structuredClone(v);
  const quarantine = async (why: string): Promise<string> => {
    const dest = `${o.path}.corrupt-${now()}`;
    await rename(o.path, dest).catch(() => {});
    return `設定ファイルが読めなかったため ${dest} に退避し、既定値で起動します（${why}）`;
  };
  const load = async (): Promise<{ value: T; warnings: string[] }> => {
    let text: string;
    try {
      text = await readFile(o.path, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { value: clone(o.defaults), warnings: [] };
      throw e;
    }
    let doc: { version?: unknown; data?: unknown };
    try {
      doc = JSON.parse(text.replace(/^\uFEFF/, ''));
      if (doc === null || typeof doc !== 'object' || typeof doc.version !== 'number' || doc.data === null || typeof doc.data !== 'object') throw new Error('形式が違います');
    } catch (e) {
      return { value: clone(o.defaults), warnings: [await quarantine((e as Error).message)] };
    }
    const fileVersion = doc.version as number;
    if (fileVersion > o.version) throw new Error(`設定ファイルの版（${fileVersion}）がこのアプリ（${o.version}）より新しいため読み込めません。新しいアプリで開くか、ファイルを退避してください: ${o.path}`);
    const warnings: string[] = [];
    let data: any = doc.data;
    if (fileVersion < o.version) {
      await atomicWriteFile(`${o.path}.bak-v${fileVersion}`, text); // 移行の前に元のファイルを残す
      try {
        for (let v = fileVersion; v < o.version; v++) {
          const step = o.migrations?.[v];
          if (!step) throw new Error(`版 ${v} → ${v + 1} の移行が定義されていません`);
          data = step(structuredClone(data));
        }
      } catch (e) {
        throw new Error(`設定の移行に失敗しました（元のファイルは ${o.path}.bak-v${fileVersion} にあります）: ${(e as Error).message}`);
      }
      warnings.push(`設定を版 ${fileVersion} から ${o.version} へ移行しました`);
    }
    const merged = { ...clone(o.defaults), ...data } as T; // 新しく増えた項目は既定値で補う
    const problem = o.validate?.(merged) ?? null;
    if (problem) return { value: clone(o.defaults), warnings: [await quarantine(problem)] };
    if (fileVersion < o.version) await atomicWriteFile(o.path, JSON.stringify({ version: o.version, data: merged }, null, 2) + '\n');
    return { value: merged, warnings };
  };
  const save = async (value: T): Promise<void> => {
    const problem = o.validate?.(value) ?? null;
    if (problem) throw new Error(`保存できない設定です: ${problem}`);
    await atomicWriteFile(o.path, JSON.stringify({ version: o.version, data: value }, null, 2) + '\n');
  };
  return {
    load: () => serial(load),
    save: (v) => serial(() => save(v)),
    update: (fn) => serial(async () => {
      const next = fn((await load()).value);
      await save(next);
      return next;
    }),
  };
};

// ================================================================ 単一インスタンス（ロックファイル）
export interface InstanceLock {
  acquired: boolean;
  /** 取れなかったときの、すでに動いているプロセスの PID。 */
  ownerPid?: number;
  release(): Promise<void>;
}
const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'; // 権限がなくても存在はしている
  }
};
/** 同じアプリを 2 つ起動しないためのロック。落ちたプロセスのロックは引き継ぎ、壊れたロックも古いものとして扱う。 */
export const acquireInstanceLock = async (path: string, { pid = process.pid, alive = isAlive }: { pid?: number; alive?: (pid: number) => boolean } = {}): Promise<InstanceLock> => {
  await mkdir(dirname(path), { recursive: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fh = await open(path, 'wx', 0o600);
      await fh.writeFile(String(pid));
      await fh.close();
      let released = false;
      return {
        acquired: true,
        release: async () => {
          if (released) return;
          released = true;
          // 自分のロックのときだけ消す（引き継がれていたら触らない）
          if ((await readFile(path, 'utf8').catch(() => '')).trim() === String(pid)) await unlink(path).catch(() => {});
        },
      };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
    const owner = Number((await readFile(path, 'utf8').catch(() => '')).trim());
    if (Number.isInteger(owner) && owner > 0 && owner !== pid && alive(owner)) return { acquired: false, ownerPid: owner, release: async () => {} };
    // 古い（落ちたプロセス・壊れた中身・自分自身の前回分）ロックを片づけて、もう一度取る
    await unlink(path).catch(() => {});
  }
  return { acquired: false, release: async () => {} };
};

// ================================================================ ローテーションつきログ
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
export interface RotatingLoggerOptions {
  path: string;
  /** 1 ファイルの上限（バイト）。超える前に切り替える。 */
  maxBytes?: number;
  /** 残す世代数（現在のファイルを除く）。 */
  maxFiles?: number;
  level?: LogLevel;
  now?: () => Date;
  /** 値を伏せるキー（JSON の fields 内の名前。大文字小文字を区別しない）。 */
  redactKeys?: string[];
}
export interface RotatingLogger {
  log(level: LogLevel, message: string, fields?: Record<string, unknown>): void;
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
  /** 書き込み待ちがすべて終わるのを待つ。 */
  flush(): Promise<void>;
}
const redact = (value: unknown, keys: Set<string>, depth = 0): unknown => {
  if (depth > 6) return '[深すぎる]';
  if (Array.isArray(value)) return value.map((v) => redact(v, keys, depth + 1));
  if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack };
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, keys.has(k.toLowerCase()) ? '[伏せました]' : redact(v, keys, depth + 1)]));
  return value;
};
/** 1 行 1 件の JSON ログ。上限を超えたら app.log → app.log.1 → app.log.2 … と繰り下げ、古いものを消す。書き込みは順番に行う。 */
export const createRotatingLogger = (o: RotatingLoggerOptions): RotatingLogger => {
  const maxBytes = o.maxBytes ?? 5 * 1024 * 1024;
  const maxFiles = Math.max(0, o.maxFiles ?? 5);
  const min = LEVELS[o.level ?? 'info'];
  const keys = new Set([...(o.redactKeys ?? []), 'password', 'token', 'secret', 'authorization', 'apikey', 'api_key', 'cookie'].map((k) => k.toLowerCase()));
  const now = o.now ?? (() => new Date());
  let chain: Promise<void> = Promise.resolve();
  let size: number | undefined;
  const rotate = async () => {
    if (maxFiles === 0) await unlink(o.path).catch(() => {});
    else {
      await unlink(`${o.path}.${maxFiles}`).catch(() => {});
      for (let i = maxFiles - 1; i >= 1; i--) await rename(`${o.path}.${i}`, `${o.path}.${i + 1}`).catch(() => {});
      await rename(o.path, `${o.path}.1`).catch(() => {});
    }
    size = 0;
  };
  const write = async (line: string) => {
    await mkdir(dirname(o.path), { recursive: true });
    if (size === undefined) size = (await stat(o.path).catch(() => null))?.size ?? 0;
    const bytes = Buffer.byteLength(line);
    if (size > 0 && size + bytes > maxBytes) await rotate();
    await appendFile(o.path, line, { mode: 0o600 });
    size += bytes;
  };
  const log = (level: LogLevel, message: string, fields?: Record<string, unknown>) => {
    if (LEVELS[level] < min) return;
    const record = { time: now().toISOString(), level, message: String(message), ...(fields ? { fields: redact(fields, keys) } : {}) };
    let line: string;
    try {
      line = JSON.stringify(record) + '\n'; // JSON なので、メッセージ内の改行は \n にエスケープされ、偽のログ行を作れない
    } catch {
      line = JSON.stringify({ time: record.time, level, message: String(message), fields: '[文字列にできません]' }) + '\n';
    }
    chain = chain.then(() => write(line)).catch(() => {}); // ログの失敗でアプリを止めない
  };
  return { log, debug: (m, f) => log('debug', m, f), info: (m, f) => log('info', m, f), warn: (m, f) => log('warn', m, f), error: (m, f) => log('error', m, f), flush: () => chain };
};

/** ログの世代ファイル（現在 + .1 … .N）の一覧。 */
export const listLogFiles = async (path: string): Promise<string[]> => {
  const dir = dirname(path);
  const base = path.slice(dir.length + 1);
  const names = (await readdir(dir).catch(() => [])).filter((n) => n === base || new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.\\d+$`).test(n));
  return names.sort((a, b) => (a === base ? -1 : b === base ? 1 : Number(a.slice(base.length + 1)) - Number(b.slice(base.length + 1)))).map((n) => join(dir, n));
};

// ================================================================ クラッシュレポート
export interface CrashReport {
  time: string;
  kind: 'uncaughtException' | 'unhandledRejection';
  name: string;
  message: string;
  stack?: string;
  app: { name: string; version: string };
  runtime: { node: string; platform: string; arch: string };
}
export interface CrashReporterOptions {
  dir: string;
  app: { name: string; version: string };
  /** 保存したあとに呼ぶ（ログ・通知など）。 */
  onReport?: (report: CrashReport, file: string) => void | Promise<void>;
  /** 保存後にプロセスを終了する（既定 true。uncaughtException のあとの継続は状態が壊れているので勧めない）。 */
  exit?: boolean;
  /** 残すレポートの数（古いものから消す）。 */
  keep?: number;
  target?: Pick<NodeJS.Process, 'on' | 'off'>;
  now?: () => Date;
  exitFn?: (code: number) => void;
}
/** Error 以外が throw されたときの説明文。循環参照・BigInt・toString が例外を投げる値でも、クラッシュ処理自身は落ちない。 */
const describeThrown = (v: unknown): string => {
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    try {
      return String(v);
    } catch {
      return Object.prototype.toString.call(v);
    }
  }
};
const sanitizeStack = (s: string | undefined, home = homedir()): string | undefined => s?.split(home).join('~'); // ユーザー名をレポートに残さない
/** 未処理の例外・Promise の拒否を、ファイルに残してから終了する。環境変数・引数・ファイル内容は含めない。戻り値は解除する関数。 */
export const installCrashReporter = (o: CrashReporterOptions): { uninstall: () => void; report: (kind: CrashReport['kind'], error: unknown) => Promise<string | null> } => {
  const target = o.target ?? process;
  const now = o.now ?? (() => new Date());
  const keep = o.keep ?? 10;
  let busy = false;
  const report = async (kind: CrashReport['kind'], error: unknown): Promise<string | null> => {
    const e = error instanceof Error ? error : new Error(describeThrown(error));
    const rec: CrashReport = {
      time: now().toISOString(), kind, name: e.name, message: sanitizeStack(e.message) ?? '', stack: sanitizeStack(e.stack),
      app: o.app, runtime: { node: process.versions.node, platform: process.platform, arch: process.arch },
    };
    const file = join(o.dir, `crash-${rec.time.replace(/[:.]/g, '-')}-${randomBytes(2).toString('hex')}.json`);
    try {
      await atomicWriteFile(file, JSON.stringify(rec, null, 2) + '\n');
      const old = (await readdir(o.dir)).filter((n) => /^crash-.*\.json$/.test(n)).sort();
      for (const n of old.slice(0, Math.max(0, old.length - keep))) await rm(join(o.dir, n), { force: true });
      await o.onReport?.(rec, file);
      return file;
    } catch {
      return null; // レポートの保存に失敗しても、元の終了処理は続ける
    }
  };
  const handler = (kind: CrashReport['kind']) => async (error: unknown) => {
    if (busy) return; // 保存中の二重発生は無視（無限ループの防止）
    busy = true;
    await report(kind, error);
    if (o.exit ?? true) (o.exitFn ?? ((c) => process.exit(c)))(1);
    busy = false;
  };
  const onException = handler('uncaughtException');
  const onRejection = handler('unhandledRejection');
  target.on('uncaughtException', onException);
  target.on('unhandledRejection', onRejection);
  return { uninstall: () => { target.off('uncaughtException', onException); target.off('unhandledRejection', onRejection); }, report };
};
