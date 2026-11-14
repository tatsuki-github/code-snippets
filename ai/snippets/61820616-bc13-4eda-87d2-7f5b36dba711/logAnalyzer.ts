/**
 * ログファイルの解析（1 行ずつストリームで読むので、数 GB でもメモリは一定）。
 * - パーサー: nginx / Apache の combined 形式（末尾の request_time も）・JSON Lines・syslog（RFC 3164）・名前つきグループの正規表現。
 * - 集計（analyzeLog）: 件数・解析できなかった行（サンプルつき）・時間範囲・ステータス / レベル別・上位 N（パス・IP など）・時間帯別（分 / 時 / 日、時差つき）・遅延のパーセンタイル・転送量・エラー数。
 * - 急増の検出（findSpikes）: 時間帯別の件数を、中央値と MAD で外れ値として見つける。IP の匿名化（maskIp）。
 * - 読み込み（readLogLines）: .gz も読め、CRLF・非常に長い行（既定 64KB で切り詰め）に対応する。
 * 上位 N はキーの数に上限があり（既定 10 万）、超えた分は other に数える。遅延は多くなったら一定数を無作為に抽出して近似する（再現できるよう乱数は固定）。
 */
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

export type LogRecord = { /** ミリ秒（UTC）。 */ time?: number; level?: string; message?: string; fields: Record<string, string | number> };
export type LogParser = (line: string) => LogRecord | null;

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
/** "10/Oct/2000:13:55:36 -0700"（combined 形式の時刻）→ ミリ秒。不正なら null。 */
export function parseClfTime(s: string): number | null {
  const m = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(s);
  if (!m) return null;
  const mon = MONTHS[m[2]!.toLowerCase()];
  if (mon === undefined || +m[4]! > 23 || +m[5]! > 59 || +m[6]! > 60) return null;
  const off = (m[7] === '-' ? -1 : 1) * (+m[8]! * 60 + +m[9]!);
  return Date.UTC(+m[3]!, mon, +m[1]!, +m[4]!, +m[5]!, +m[6]!) - off * 60_000;
}
const unescapeLog = (s: string) => s.replace(/\\x22/g, '"').replace(/\\(["\\])/g, '$1');

const COMBINED = /^(\S+) (\S+) (\S+) \[([^\]]+)\] "((?:[^"\\]|\\.)*)" (\d{3}) (\d+|-) "((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)"(?: (\S+))?(?: (\S+))?\s*$/;
/** nginx / Apache の combined 形式（末尾に request_time などが 1〜2 個続いてもよい）。fields: ip user method path query protocol status bytes referer userAgent request_time upstream_time。 */
export const parseCombinedLog: LogParser = (line) => {
  const m = COMBINED.exec(line);
  if (!m) return null;
  const time = parseClfTime(m[4]!);
  if (time === null) return null;
  const request = unescapeLog(m[5]!);
  const rm = /^([A-Z]+) (\S+)(?: (HTTP\/[\d.]+))?$/.exec(request);
  const target = rm?.[2] ?? request;
  const q = target.indexOf('?');
  const num = (s: string | undefined) => (s !== undefined && /^\d+(\.\d+)?$/.test(s) ? Number(s) : undefined);
  const fields: Record<string, string | number> = { ip: m[1]!, user: m[3]!, method: rm?.[1] ?? '-', path: q === -1 ? target : target.slice(0, q), query: q === -1 ? '' : target.slice(q + 1), protocol: rm?.[3] ?? '-', status: Number(m[6]), bytes: m[7] === '-' ? 0 : Number(m[7]), referer: unescapeLog(m[8]!), userAgent: unescapeLog(m[9]!) };
  const rt = num(m[10]);
  if (rt !== undefined) fields.request_time = rt;
  const ut = num(m[11]);
  if (ut !== undefined) fields.upstream_time = ut;
  return { time, fields };
};

const TIME_KEYS = ['time', 'timestamp', 'ts', '@timestamp', 'datetime', 'date', 't'];
const LEVEL_KEYS = ['level', 'severity', 'lvl', 'loglevel'];
const MESSAGE_KEYS = ['message', 'msg', 'log', 'event'];
/** 数値（秒 / ミリ秒を桁で判定）か ISO 8601 の文字列をミリ秒にする。 */
export function toEpochMs(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e11 ? Math.round(v * 1000) : Math.round(v);
  if (typeof v === 'string' && v.trim()) {
    if (/^\d+(\.\d+)?$/.test(v.trim())) return toEpochMs(Number(v));
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}
/** JSON Lines。時刻・レベル・メッセージのキーは自動で探す（指定もできる）。入れ子は a.b の形に平らにする。 */
export function parseJsonLogLine(keys: { time?: string; level?: string; message?: string } = {}): LogParser {
  return (line) => {
    const t = line.trim();
    if (!t.startsWith('{')) return null;
    let obj: unknown;
    try {
      obj = JSON.parse(t);
    } catch {
      return null;
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const fields: Record<string, string | number> = {};
    const walk = (o: Record<string, unknown>, prefix: string, depth: number) => {
      for (const [k, v] of Object.entries(o)) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v) && depth < 4) walk(v as Record<string, unknown>, key, depth + 1);
        else if (typeof v === 'number' || typeof v === 'string') fields[key] = v;
        else if (typeof v === 'boolean') fields[key] = String(v);
      }
    };
    walk(obj as Record<string, unknown>, '', 0);
    const pick = (names: string[]) => names.find((n) => n in fields);
    const tk = keys.time ?? pick(TIME_KEYS);
    const lk = keys.level ?? pick(LEVEL_KEYS);
    const mk = keys.message ?? pick(MESSAGE_KEYS);
    return { time: tk ? (toEpochMs(fields[tk]) ?? undefined) : undefined, level: lk && fields[lk] !== undefined ? String(fields[lk]).toLowerCase() : undefined, message: mk && fields[mk] !== undefined ? String(fields[mk]) : undefined, fields };
  };
}
/** syslog（RFC 3164: "Nov 14 12:00:00 host prog[123]: message"）。年は書かれていないので year で補う（既定は現在の年）。時刻は UTC として扱う（tzOffsetMinutes で補正）。 */
export function parseSyslogLine(options: { year?: number; tzOffsetMinutes?: number } = {}): LogParser {
  return (line) => {
    const m = /^(\w{3}) +(\d{1,2}) (\d{2}):(\d{2}):(\d{2}) (\S+) ([^\s:[]+)(?:\[(\d+)\])?: ?(.*)$/.exec(line);
    if (!m) return null;
    const mon = MONTHS[m[1]!.toLowerCase()];
    if (mon === undefined) return null;
    const time = Date.UTC(options.year ?? new Date().getUTCFullYear(), mon, +m[2]!, +m[3]!, +m[4]!, +m[5]!) - (options.tzOffsetMinutes ?? 0) * 60_000;
    const fields: Record<string, string | number> = { host: m[6]!, program: m[7]! };
    if (m[8]) fields.pid = Number(m[8]);
    const msg = m[9]!;
    const lm = /\b(emerg|alert|crit|critical|error|err|warn|warning|notice|info|debug)\b/i.exec(msg);
    return { time, level: lm ? normalizeLevel(lm[1]!) : undefined, message: msg, fields };
  };
}
/** 名前つきグループの正規表現でパースする。time グループは日時の文字列、level・message グループがあれば使う。数字だけの値は数値にする。 */
export function parseWithRegex(re: RegExp): LogParser {
  return (line) => {
    const g = re.exec(line)?.groups;
    if (!g) return null;
    const fields: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(g)) if (v !== undefined) fields[k] = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
    return { time: g.time ? (toEpochMs(g.time) ?? undefined) : undefined, level: g.level ? normalizeLevel(g.level) : undefined, message: g.message, fields };
  };
}
const normalizeLevel = (l: string) => ({ err: 'error', crit: 'critical', warn: 'warning', emerg: 'fatal', alert: 'fatal' } as Record<string, string>)[l.toLowerCase()] ?? l.toLowerCase();

export const maskIp = (ip: string): string => {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.replace(/\.\d+$/, '.0');
  if (ip.includes(':')) return `${ip.split(':').slice(0, 3).join(':')}::`; // IPv6 は先頭 48 ビットだけ残す
  return ip;
};
/** 最近順位法のパーセンタイル（昇順に並べた配列。p は 0〜100）。 */
export function percentile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))]!;
}

export type AnalyzeOptions = {
  /** 上位に出す件数（既定 10）。 */
  topN?: number;
  /** 上位を数えるフィールド（既定 path と ip）。 */
  topFields?: readonly string[];
  /** 時間帯別の単位（既定 hour）。 */
  bucket?: 'minute' | 'hour' | 'day';
  /** 時間帯・日の区切りの時差（日本は 540）。 */
  tzOffsetMinutes?: number;
  /** 遅延として集計するフィールド（既定 request_time）。 */
  latencyField?: string;
  /** その値の単位（既定 seconds。結果は常にミリ秒）。 */
  latencyUnit?: 'seconds' | 'ms';
  /** エラーとみなす条件（既定: ステータス 500 以上、またはレベルが error / critical / fatal）。 */
  isError?: (r: LogRecord) => boolean;
  /** 上位を数えるキーの数の上限（既定 100,000）。 */
  maxKeys?: number;
  /** 遅延の標本の数の上限（既定 200,000。超えたら無作為に抽出）。 */
  maxLatencySamples?: number;
  /** 解析できなかった行のサンプルの数（既定 5）。 */
  sampleUnparsed?: number;
  /** IP を匿名化して数える。 */
  maskIps?: boolean;
  from?: Date;
  to?: Date;
};
export type LogReport = {
  total: number;
  parsed: number;
  unparsed: number;
  unparsedSamples: string[];
  timeRange: { from: string; to: string } | null;
  errors: number;
  byLevel: Record<string, number>;
  byStatusClass: Record<string, number>;
  byStatus: Record<string, number>;
  top: Record<string, { key: string; count: number }[]>;
  /** 上位のキーの数が上限を超えて、数えきれなかった件数。 */
  otherKeys: Record<string, number>;
  timeline: { bucket: string; count: number; errors: number }[];
  latency: { count: number; avg: number; p50: number; p90: number; p95: number; p99: number; max: number; sampled: boolean } | null;
  bytes: number;
  /** 範囲（from・to）の外で除いた行。 */
  filteredOut: number;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const STEP = { minute: 60_000, hour: 3_600_000, day: 86_400_000 } as const;
/** 時差を足した、バケットの見出し（YYYY-MM-DDTHH:mm。タイムゾーンの表記は付けない）。 */
const bucketLabel = (t: number, unit: 'minute' | 'hour' | 'day') => {
  const d = new Date(t);
  const day = `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return unit === 'day' ? day : `${day}T${pad(d.getUTCHours())}:${unit === 'hour' ? '00' : pad(d.getUTCMinutes())}`;
};

/** ログを解析する。lines は 1 行ずつの文字列（readLogLines の結果など）。 */
export async function analyzeLog(lines: AsyncIterable<string> | Iterable<string>, parser: LogParser, options: AnalyzeOptions = {}): Promise<LogReport> {
  const topFields = options.topFields ?? ['path', 'ip'];
  const maxKeys = options.maxKeys ?? 100_000;
  const maxSamples = options.maxLatencySamples ?? 200_000;
  const tz = options.tzOffsetMinutes ?? 0;
  const unit = options.bucket ?? 'hour';
  const step = STEP[unit];
  const latencyField = options.latencyField ?? 'request_time';
  const scale = options.latencyUnit === 'ms' ? 1 : 1000;
  const rnd = mulberry32(1);
  const isError = options.isError ?? ((r) => (typeof r.fields.status === 'number' && r.fields.status >= 500) || ['error', 'critical', 'fatal'].includes(r.level ?? ''));
  const rep: LogReport = { total: 0, parsed: 0, unparsed: 0, unparsedSamples: [], timeRange: null, errors: 0, byLevel: {}, byStatusClass: {}, byStatus: {}, top: {}, otherKeys: {}, timeline: [], latency: null, bytes: 0, filteredOut: 0 };
  const counters = new Map<string, Map<string, number>>(topFields.map((f) => [f, new Map()]));
  const timeline = new Map<number, { count: number; errors: number }>();
  const samples: number[] = [];
  let latSeen = 0;
  let latSum = 0;
  let latMax = 0;
  let minT = Infinity;
  let maxT = -Infinity;
  const inc = (m: Record<string, number>, k: string) => void (m[k] = (m[k] ?? 0) + 1);
  const from = options.from?.getTime();
  const to = options.to?.getTime();

  for await (const line of lines as AsyncIterable<string>) {
    if (!line.trim()) continue;
    rep.total++;
    const r = parser(line);
    if (!r) {
      rep.unparsed++;
      if (rep.unparsedSamples.length < (options.sampleUnparsed ?? 5)) rep.unparsedSamples.push(line.slice(0, 300));
      continue;
    }
    if (r.time !== undefined && ((from !== undefined && r.time < from) || (to !== undefined && r.time >= to))) {
      rep.filteredOut++;
      continue;
    }
    rep.parsed++;
    const err = isError(r);
    if (err) rep.errors++;
    if (r.level) inc(rep.byLevel, r.level);
    const status = r.fields.status;
    if (typeof status === 'number') {
      inc(rep.byStatusClass, `${Math.floor(status / 100)}xx`);
      inc(rep.byStatus, String(status));
    }
    if (typeof r.fields.bytes === 'number') rep.bytes += r.fields.bytes;
    for (const f of topFields) {
      let v = r.fields[f];
      if (v === undefined) continue;
      v = String(v);
      if (options.maskIps && f === 'ip') v = maskIp(v);
      const m = counters.get(f)!;
      if (m.has(v) || m.size < maxKeys) m.set(v, (m.get(v) ?? 0) + 1);
      else rep.otherKeys[f] = (rep.otherKeys[f] ?? 0) + 1;
    }
    if (r.time !== undefined) {
      minT = Math.min(minT, r.time);
      maxT = Math.max(maxT, r.time);
      const key = Math.floor((r.time + tz * 60_000) / step) * step;
      const b = timeline.get(key) ?? { count: 0, errors: 0 };
      b.count++;
      if (err) b.errors++;
      timeline.set(key, b);
    }
    const lat = r.fields[latencyField];
    if (typeof lat === 'number' && lat >= 0) {
      const ms = lat * scale;
      latSeen++;
      latSum += ms;
      latMax = Math.max(latMax, ms);
      if (samples.length < maxSamples) samples.push(ms);
      else {
        const j = Math.floor(rnd() * latSeen); // 一定数の標本を、全体から等しい確率で残す（reservoir sampling）
        if (j < maxSamples) samples[j] = ms;
      }
    }
  }
  if (minT !== Infinity) rep.timeRange = { from: new Date(minT).toISOString(), to: new Date(maxT).toISOString() };
  for (const [f, m] of counters) rep.top[f] = [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1)).slice(0, options.topN ?? 10);
  rep.timeline = [...timeline].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ bucket: bucketLabel(t, unit), ...v }));
  if (latSeen) {
    samples.sort((a, b) => a - b);
    rep.latency = { count: latSeen, avg: latSum / latSeen, p50: percentile(samples, 50), p90: percentile(samples, 90), p95: percentile(samples, 95), p99: percentile(samples, 99), max: latMax, sampled: latSeen > maxSamples };
  }
  return rep;
}

/** ログファイルを 1 行ずつ読む（.gz も可・CRLF・長すぎる行は maxLineBytes で切り詰める）。 */
export async function* readLogLines(path: string, options: { maxLineBytes?: number; onTruncated?: (lineNo: number) => void } = {}): AsyncGenerator<string> {
  const max = options.maxLineBytes ?? 65_536;
  const raw = createReadStream(path, { highWaterMark: 1 << 20 });
  const stream = path.endsWith('.gz') ? raw.pipe(createGunzip()) : raw;
  raw.on('error', (e) => stream.destroy(e));
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  let n = 0;
  for await (const line of rl) {
    n++;
    if (line.length > max) {
      options.onTruncated?.(n);
      yield line.slice(0, max);
    } else yield line;
  }
}

/**
 * 時間帯別の件数から、急に増えた時間帯を見つける。中央値と MAD（中央絶対偏差）で外れ値を判定するので、一部の大きな値に引きずられない。
 * 修正 Z スコアが threshold（既定 3.5）を超え、件数が minCount 以上のものを返す。
 */
export function findSpikes(timeline: readonly { bucket: string; count: number }[], options: { threshold?: number; minCount?: number } = {}): { bucket: string; count: number; score: number }[] {
  if (timeline.length < 4) return [];
  const counts = timeline.map((t) => t.count).sort((a, b) => a - b);
  const med = (xs: number[]) => (xs.length % 2 ? xs[(xs.length - 1) / 2]! : (xs[xs.length / 2 - 1]! + xs[xs.length / 2]!) / 2);
  const m = med(counts);
  const mad = med(counts.map((c) => Math.abs(c - m)).sort((a, b) => a - b)) || 0.5; // 全部同じ値でも割れるように
  return timeline.filter((t) => t.count >= (options.minCount ?? 5)).map((t) => ({ bucket: t.bucket, count: t.count, score: (0.6745 * (t.count - m)) / mad })).filter((t) => t.score > (options.threshold ?? 3.5));
}
