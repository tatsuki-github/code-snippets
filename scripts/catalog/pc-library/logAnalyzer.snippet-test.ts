import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyzeLog, findSpikes, maskIp, parseClfTime, parseCombinedLog, parseJsonLogLine, parseSyslogLine, parseWithRegex, percentile, readLogLines, toEpochMs } from './logAnalyzer';

let dir = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'loganalyzer-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));
const py = (script: string, ...args: string[]) => {
  const r = spawnSync('python3', ['-c', script, ...args], { encoding: 'utf8', maxBuffer: 1 << 29 });
  if (r.status !== 0) throw new Error(`python: ${r.stderr}`);
  return r.stdout;
};
const T = (s: string) => Date.parse(s);

describe('時刻', () => {
  it('parseClfTime: 時差つき・不正な値', () => {
    expect(parseClfTime('10/Oct/2000:13:55:36 -0700')).toBe(T('2000-10-10T20:55:36Z'));
    expect(parseClfTime('01/Jan/2026:00:00:00 +0900')).toBe(T('2025-12-31T15:00:00Z'));
    expect(parseClfTime('29/Feb/2024:12:00:00 +0000')).toBe(T('2024-02-29T12:00:00Z'));
    for (const bad of ['', '10/Foo/2000:13:55:36 -0700', '10/Oct/2000:25:00:00 +0000', '10/Oct/2000 13:55:36 +0000', '10/Oct/2000:13:55:36']) expect(parseClfTime(bad), bad).toBeNull();
  });
  it('toEpochMs: 秒・ミリ秒を桁で判定、ISO の文字列、不正', () => {
    expect(toEpochMs(1_700_000_000)).toBe(1_700_000_000_000);
    expect(toEpochMs(1_700_000_000_123)).toBe(1_700_000_000_123);
    expect(toEpochMs('1700000000')).toBe(1_700_000_000_000);
    expect(toEpochMs('2026-01-31T12:00:00Z')).toBe(T('2026-01-31T12:00:00Z'));
    expect(toEpochMs('2026-01-31T12:00:00+09:00')).toBe(T('2026-01-31T03:00:00Z'));
    for (const bad of ['', 'not a date', null, undefined, NaN, {}]) expect(toEpochMs(bad), String(bad)).toBeNull();
  });
});

describe('parseCombinedLog', () => {
  const line = '203.0.113.9 - alice [10/Oct/2000:13:55:36 -0700] "GET /a/b.html?x=1&y=2 HTTP/1.1" 200 2326 "http://ref.example/" "Mozilla/5.0 (X11)" 0.123 0.100';
  it('標準的な行: 各フィールドと、パスとクエリの分離・末尾の request_time・upstream_time', () => {
    expect(parseCombinedLog(line)).toEqual({ time: T('2000-10-10T20:55:36Z'), fields: { ip: '203.0.113.9', user: 'alice', method: 'GET', path: '/a/b.html', query: 'x=1&y=2', protocol: 'HTTP/1.1', status: 200, bytes: 2326, referer: 'http://ref.example/', userAgent: 'Mozilla/5.0 (X11)', request_time: 0.123, upstream_time: 0.1 } });
  });
  it('難しい行: IPv6・バイト数が -・UA の中のエスケープされた引用符・\\x22・日本語・HTTP/2・空の UA', () => {
    const p = (l: string) => parseCombinedLog(l)!;
    expect(p('2001:db8::1 - - [01/Jan/2026:00:00:00 +0900] "GET / HTTP/2.0" 304 - "-" "-"').fields).toMatchObject({ ip: '2001:db8::1', bytes: 0, status: 304, protocol: 'HTTP/2.0', path: '/', query: '' });
    expect(p('1.2.3.4 - - [01/Jan/2026:00:00:00 +0900] "GET / HTTP/1.1" 200 10 "-" "Agent \\"quoted\\" \\x22more\\x22"').fields.userAgent).toBe('Agent "quoted" "more"');
    expect(p('1.2.3.4 - - [01/Jan/2026:00:00:00 +0900] "GET /検索?q=日本語 HTTP/1.1" 200 10 "-" ""').fields).toMatchObject({ path: '/検索', query: 'q=日本語', userAgent: '' });
    expect(p('1.2.3.4 - - [01/Jan/2026:00:00:00 +0900] "GET / HTTP/1.1" 200 10 "-" "ua" 0.5').fields).toMatchObject({ request_time: 0.5 });
    expect(p('1.2.3.4 - - [01/Jan/2026:00:00:00 +0900] "GET / HTTP/1.1" 200 10 "-" "ua" -').fields.request_time).toBeUndefined(); // - は値なし
  });
  it('不正なリクエスト行（スキャナーの不正なバイト列）も 1 行として読める。メソッドは -', () => {
    const r = parseCombinedLog('1.2.3.4 - - [01/Jan/2026:00:00:00 +0000] "\\x16\\x03\\x01\\x02\\x00" 400 150 "-" "-"')!;
    expect(r.fields).toMatchObject({ method: '-', status: 400 });
    expect(parseCombinedLog('1.2.3.4 - - [01/Jan/2026:00:00:00 +0000] "-" 408 0 "-" "-"')!.fields.method).toBe('-');
  });
  it('形式の違う行・壊れた行・日時が不正な行は null（例外にならない）', () => {
    for (const bad of ['', 'garbage', '1.2.3.4 - - [bad time] "GET / HTTP/1.1" 200 1 "-" "-"', '1.2.3.4 - - [01/Jan/2026:00:00:00 +0000] "GET / HTTP/1.1" 20 1 "-" "-"', '1.2.3.4 - - [01/Jan/2026:00:00:00 +0000] "GET / HTTP/1.1" 200 1', '{"json": true}', 'x'.repeat(100_000)]) expect(parseCombinedLog(bad), bad.slice(0, 20)).toBeNull();
  });
  it('ReDoS にならない: 引用符だらけの長い行でも一瞬で終わる', () => {
    const t = Date.now();
    parseCombinedLog(`1.2.3.4 - - [01/Jan/2026:00:00:00 +0000] "${'\\"'.repeat(20_000)}`);
    parseCombinedLog(`1.2.3.4 - - [01/Jan/2026:00:00:00 +0000] "GET / HTTP/1.1" 200 1 "${'a '.repeat(30_000)}`);
    expect(Date.now() - t).toBeLessThan(1500);
  });
});

describe('その他のパーサー', () => {
  it('JSON Lines: キーの自動判定・秒 / ミリ秒 / ISO・レベルの小文字化・入れ子の平坦化・壊れた行', () => {
    const p = parseJsonLogLine();
    expect(p('{"time":"2026-01-31T00:00:00Z","level":"ERROR","msg":"boom","req":{"id":"a1","ms":12},"ok":true,"tags":["x"],"n":null}')).toEqual({ time: T('2026-01-31T00:00:00Z'), level: 'error', message: 'boom', fields: { time: '2026-01-31T00:00:00Z', level: 'ERROR', msg: 'boom', 'req.id': 'a1', 'req.ms': 12, ok: 'true' } });
    expect(p('{"ts":1700000000,"severity":"warn"}')!.time).toBe(1_700_000_000_000);
    expect(p('{"@timestamp":1700000000123}')!.time).toBe(1_700_000_000_123);
    expect(parseJsonLogLine({ time: 'when', level: 'lv', message: 'text' })('{"when":"2026-01-31T00:00:00Z","lv":"Info","text":"hi"}')).toMatchObject({ level: 'info', message: 'hi', time: T('2026-01-31T00:00:00Z') });
    for (const bad of ['', 'plain text', '{broken', '[1,2]', '123', 'null', '  not json {"a":1}']) expect(p(bad), bad).toBeNull();
    expect(p('{"a":1}')).toEqual({ time: undefined, level: undefined, message: undefined, fields: { a: 1 } });
  });
  it('syslog（RFC 3164）: 年の補完・時差・プロセス ID・レベルの推定', () => {
    const p = parseSyslogLine({ year: 2026, tzOffsetMinutes: 540 });
    expect(p('Nov  4 12:00:00 web01 sshd[1234]: error: Failed password for root')).toEqual({ time: T('2026-11-04T03:00:00Z'), level: 'error', message: 'error: Failed password for root', fields: { host: 'web01', program: 'sshd', pid: 1234 } });
    expect(p('Jan 31 23:59:59 host kernel: warning: something')!.level).toBe('warning');
    expect(p('Jan 31 23:59:59 host cron: just text')!.level).toBeUndefined();
    for (const bad of ['', 'garbage', 'Foo  4 12:00:00 host p: m', '2026-01-31 12:00:00 host p: m']) expect(p(bad), bad).toBeNull();
  });
  it('正規表現（名前つきグループ）: 数値は数値に、time・level・message を使う', () => {
    const p = parseWithRegex(/^(?<time>\S+) \[(?<level>\w+)\] (?<user>\w+) took (?<ms>\d+)ms (?<message>.*)$/);
    expect(p('2026-01-31T00:00:00Z [WARN] taro took 250ms slow query')).toEqual({ time: T('2026-01-31T00:00:00Z'), level: 'warning', message: 'slow query', fields: { time: '2026-01-31T00:00:00Z', level: 'WARN', user: 'taro', ms: 250, message: 'slow query' } });
    expect(p('no match')).toBeNull();
  });
  it('maskIp / percentile', () => {
    expect(maskIp('203.0.113.77')).toBe('203.0.113.0');
    expect(maskIp('2001:db8:abcd:1234:5678::1')).toBe('2001:db8:abcd::');
    expect(maskIp('unknown')).toBe('unknown');
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect([0, 10, 50, 90, 95, 99, 100].map((p) => percentile(xs, p))).toEqual([1, 1, 5, 9, 10, 10, 10]); // 最近順位法
    expect(percentile([], 50)).toBe(0);
    expect(percentile([7], 99)).toBe(7);
  });
});

describe('analyzeLog', () => {
  const mk = (ip: string, t: string, path: string, status: number, rt?: number, bytes = 100) => `${ip} - - [${t}] "GET ${path} HTTP/1.1" ${status} ${bytes} "-" "ua"${rt === undefined ? '' : ` ${rt}`}`;
  const lines = [
    mk('1.1.1.1', '31/Jan/2026:10:05:00 +0000', '/a', 200, 0.1),
    mk('1.1.1.1', '31/Jan/2026:10:20:00 +0000', '/a', 200, 0.2),
    mk('2.2.2.2', '31/Jan/2026:10:59:59 +0000', '/b', 500, 1.5),
    mk('3.3.3.3', '31/Jan/2026:11:00:00 +0000', '/b', 404, 0.05),
    mk('3.3.3.3', '31/Jan/2026:11:30:00 +0000', '/c', 503, 3),
    'this line is not a log',
    '',
    mk('4.4.4.4', '01/Feb/2026:00:10:00 +0000', '/a', 301, 0.3),
  ];
  it('件数・エラー・ステータス別・上位・時間帯別（時差つき）・遅延・転送量・時間範囲', async () => {
    const r = await analyzeLog(lines, parseCombinedLog, { tzOffsetMinutes: 540, topN: 2 });
    expect(r).toMatchObject({ total: 7, parsed: 6, unparsed: 1, unparsedSamples: ['this line is not a log'], errors: 2, bytes: 600, filteredOut: 0 });
    expect(r.byStatusClass).toEqual({ '2xx': 2, '5xx': 2, '4xx': 1, '3xx': 1 });
    expect(r.byStatus).toMatchObject({ '200': 2, '500': 1, '503': 1 });
    expect(r.top.path).toEqual([{ key: '/a', count: 3 }, { key: '/b', count: 2 }]);
    expect(r.top.ip).toEqual([{ key: '1.1.1.1', count: 2 }, { key: '3.3.3.3', count: 2 }]); // 同数はキーの昇順
    expect(r.timeRange).toEqual({ from: '2026-01-31T10:05:00.000Z', to: '2026-02-01T00:10:00.000Z' });
    expect(r.timeline).toEqual([{ bucket: '2026-01-31T19:00', count: 3, errors: 1 }, { bucket: '2026-01-31T20:00', count: 2, errors: 1 }, { bucket: '2026-02-01T09:00', count: 1, errors: 0 }]);
    expect(r.latency).toMatchObject({ count: 6, p50: 200, p90: 3000, max: 3000, sampled: false });
    expect(r.latency!.avg).toBeCloseTo((100 + 200 + 1500 + 50 + 3000 + 300) / 6);
  });
  it('時間帯の単位（分・日）・期間の絞り込み（from は含み to は含まない）・匿名化', async () => {
    expect((await analyzeLog(lines, parseCombinedLog, { bucket: 'day' })).timeline).toEqual([{ bucket: '2026-01-31', count: 5, errors: 2 }, { bucket: '2026-02-01', count: 1, errors: 0 }]);
    expect((await analyzeLog(lines, parseCombinedLog, { bucket: 'minute' })).timeline[0]).toEqual({ bucket: '2026-01-31T10:05', count: 1, errors: 0 });
    const r = await analyzeLog(lines, parseCombinedLog, { from: new Date('2026-01-31T11:00:00Z'), to: new Date('2026-02-01T00:00:00Z') });
    expect([r.parsed, r.filteredOut]).toEqual([2, 4]);
    const m = await analyzeLog([mk('203.0.113.77', '31/Jan/2026:10:00:00 +0000', '/', 200)], parseCombinedLog, { maskIps: true });
    expect(m.top.ip).toEqual([{ key: '203.0.113.0', count: 1 }]);
  });
  it('遅延の単位（ms）・エラー条件の変更・レベル別（JSON）', async () => {
    const r = await analyzeLog(['{"level":"error","dur":5}', '{"level":"info","dur":15}', '{"level":"warn","dur":25}'], parseJsonLogLine(), { latencyField: 'dur', latencyUnit: 'ms', topFields: [] });
    expect(r.byLevel).toEqual({ error: 1, info: 1, warn: 1 });
    expect(r.errors).toBe(1);
    expect(r.latency).toMatchObject({ count: 3, p50: 15, max: 25 });
    const custom = await analyzeLog(lines, parseCombinedLog, { isError: (x) => x.fields.status === 404 });
    expect(custom.errors).toBe(1);
  });
  it('上位のキーの数の上限: 超えた分は otherKeys に数える（メモリが増え続けない）', async () => {
    const many = Array.from({ length: 50 }, (_, i) => mk('9.9.9.9', '31/Jan/2026:10:00:00 +0000', `/p${i}`, 200));
    const r = await analyzeLog(many, parseCombinedLog, { maxKeys: 5, topFields: ['path'] });
    expect(r.top.path).toHaveLength(5);
    expect(r.otherKeys.path).toBe(45);
  });
  it('遅延が多いときは無作為に抽出して近似し（sampled）、結果は毎回同じ', async () => {
    const many = Array.from({ length: 5000 }, (_, i) => mk('1.1.1.1', '31/Jan/2026:10:00:00 +0000', '/', 200, (i % 100) / 100));
    const a = await analyzeLog(many, parseCombinedLog, { maxLatencySamples: 500 });
    const b = await analyzeLog(many, parseCombinedLog, { maxLatencySamples: 500 });
    expect(a.latency).toEqual(b.latency);
    expect(a.latency!.sampled).toBe(true);
    expect(a.latency!.count).toBe(5000);
    expect(Math.abs(a.latency!.p50 - 490)).toBeLessThan(120); // 真の中央値は約 490 ms
    expect(a.latency!.max).toBe(990);
  });
  it('解析できない行のサンプルは件数を限る。非同期の入力も受け取れる', async () => {
    const bad = Array.from({ length: 20 }, (_, i) => `bad ${i}`);
    expect((await analyzeLog(bad, parseCombinedLog, { sampleUnparsed: 3 })).unparsedSamples).toEqual(['bad 0', 'bad 1', 'bad 2']);
    async function* gen() {
      yield lines[0]!;
    }
    expect((await analyzeLog(gen(), parseCombinedLog)).parsed).toBe(1);
    expect(await analyzeLog([], parseCombinedLog)).toMatchObject({ total: 0, timeRange: null, latency: null, timeline: [] });
  });
});

describe('readLogLines', () => {
  it('通常・gzip・CRLF・最後の改行なし。長すぎる行は切り詰めて通知する', async () => {
    const text = 'line1\r\nline2\nlast without newline';
    await writeFile(join(dir, 'a.log'), text);
    await writeFile(join(dir, 'a.log.gz'), gzipSync(Buffer.from(text)));
    for (const f of ['a.log', 'a.log.gz']) {
      const got: string[] = [];
      for await (const l of readLogLines(join(dir, f))) got.push(l);
      expect(got, f).toEqual(['line1', 'line2', 'last without newline']);
    }
    await writeFile(join(dir, 'long.log'), `short\n${'x'.repeat(200_000)}\nafter\n`);
    const got: string[] = [];
    const truncated: number[] = [];
    for await (const l of readLogLines(join(dir, 'long.log'), { maxLineBytes: 1000, onTruncated: (n) => truncated.push(n) })) got.push(l);
    expect(got.map((l) => l.length)).toEqual([5, 1000, 5]);
    expect(truncated).toEqual([2]);
  });
  it('存在しないファイル・壊れた gzip は例外', async () => {
    await expect(readLogLines(join(dir, 'nope.log')).next()).rejects.toThrow(/ENOENT/);
    await writeFile(join(dir, 'bad.log.gz'), 'not gzip data');
    await expect((async () => { for await (const _ of readLogLines(join(dir, 'bad.log.gz'))); })()).rejects.toThrow();
  });
});

describe('findSpikes', () => {
  const tl = (counts: number[]) => counts.map((count, i) => ({ bucket: `b${i}`, count }));
  it('中央値と MAD で、急に増えた時間帯だけを見つける（一部の大きな値に引きずられない）', () => {
    const s = findSpikes(tl([10, 12, 11, 9, 10, 13, 11, 500, 10, 12]));
    expect(s.map((x) => x.bucket)).toEqual(['b7']);
    expect(s[0]!.score).toBeGreaterThan(3.5);
    expect(findSpikes(tl([10, 12, 11, 9, 10, 13, 11, 12, 10, 12]))).toEqual([]);
    expect(findSpikes(tl([5, 5, 5, 5, 5, 5, 200]))).toHaveLength(1); // 全部同じ値の中の 1 つ（MAD が 0）
  });
  it('minCount・threshold・短すぎる入力', () => {
    expect(findSpikes(tl([1, 1, 1, 1, 1, 1, 4]))).toEqual([]); // 小さな件数の揺れは無視（minCount 5）
    expect(findSpikes(tl([1, 1, 1, 1, 1, 1, 4]), { minCount: 1 })).toHaveLength(1);
    expect(findSpikes(tl([10, 12, 11, 9, 10, 40]), { threshold: 100 })).toEqual([]);
    expect(findSpikes(tl([1, 2, 100]))).toEqual([]);
    expect(findSpikes([])).toEqual([]);
  });
});

describe('Python で独立に計算した結果との突き合わせ（ランダムな 20,000 行の nginx ログ）', () => {
  it('件数・ステータス別・上位のパス・転送量・遅延のパーセンタイル・日本時間の時間帯別が一致する', async () => {
    const f = join(dir, 'big.log');
    const expected = JSON.parse(
      py(
        `
import random, sys, json, collections, datetime
random.seed(42)
paths = ['/', '/api/items', '/api/items/1', '/login', '/static/app.js', '/検索', '/health']
statuses = [200]*60 + [301]*5 + [304]*10 + [404]*10 + [500]*3 + [502]*2
uas = ['Mozilla/5.0', 'curl/8.0', 'Agent "quoted"']
base = datetime.datetime(2026, 1, 30, 22, 0, 0, tzinfo=datetime.timezone.utc)
lines = []; recs = []
for i in range(20000):
    t = base + datetime.timedelta(seconds=random.randint(0, 3*86400))
    off = random.choice([0, 540, -420])
    local = t + datetime.timedelta(minutes=off)
    ts = local.strftime('%d/%b/%Y:%H:%M:%S') + ' ' + ('+' if off >= 0 else '-') + '%02d%02d' % (abs(off)//60, abs(off)%60)
    ip = random.choice(['10.0.0.%d' % random.randint(1, 20), '2001:db8::%x' % random.randint(1, 5)])
    p = random.choice(paths); q = random.choice(['', '?a=1', '?q=%E3%81%82'])
    st = random.choice(statuses); by = random.choice([0, 0, random.randint(1, 100000)])
    ua = random.choice(uas)
    rt = round(random.uniform(0, 2) ** 2, 3)
    ua_esc = ua.replace('"', '\\\\"')
    lines.append('%s - - [%s] "GET %s%s HTTP/1.1" %d %s "-" "%s" %s' % (ip, ts, p, q, st, '-' if by == 0 else by, ua_esc, rt))
    recs.append((t, ip, p, st, by, rt))
open(sys.argv[1], 'w', encoding='utf-8').write('\\n'.join(lines) + '\\n')
cls = collections.Counter('%dxx' % (r[3]//100) for r in recs)
top = collections.Counter(r[2] for r in recs)
ms = sorted(r[5]*1000 for r in recs)
import math
def pct(p): return ms[min(len(ms)-1, max(0, math.ceil(p/100*len(ms))-1))]
tl = collections.Counter()
for r in recs:
    j = r[0] + datetime.timedelta(minutes=540)
    tl[j.strftime('%Y-%m-%dT%H:00')] += 1
print(json.dumps({'total': len(recs), 'cls': cls, 'top': sorted(top.items(), key=lambda kv: (-kv[1], kv[0]))[:5], 'bytes': sum(r[4] for r in recs), 'errors': sum(1 for r in recs if r[3] >= 500),
  'p50': pct(50), 'p90': pct(90), 'p95': pct(95), 'p99': pct(99), 'max': ms[-1], 'avg': sum(ms)/len(ms), 'timeline': sorted(tl.items()), 'ips': len(set(r[1] for r in recs))}, ensure_ascii=False))`,
        f,
      ),
    ) as { total: number; cls: Record<string, number>; top: [string, number][]; bytes: number; errors: number; p50: number; p90: number; p95: number; p99: number; max: number; avg: number; timeline: [string, number][]; ips: number };
    const r = await analyzeLog(readLogLines(f), parseCombinedLog, { tzOffsetMinutes: 540, topFields: ['path', 'ip'], topN: 5 });
    expect(r.unparsed, r.unparsedSamples.join('\n')).toBe(0);
    expect(r.total).toBe(expected.total);
    expect(r.byStatusClass).toEqual(expected.cls);
    expect(r.top.path.map((x) => [x.key, x.count])).toEqual(expected.top);
    expect(r.bytes).toBe(expected.bytes);
    expect(r.errors).toBe(expected.errors);
    expect(r.latency).toMatchObject({ p50: expected.p50, p90: expected.p90, p95: expected.p95, p99: expected.p99, max: expected.max });
    expect(r.latency!.avg).toBeCloseTo(expected.avg, 6);
    expect(r.timeline.map((b) => [b.bucket, b.count])).toEqual(expected.timeline);
    const ips = await analyzeLog(readLogLines(f), parseCombinedLog, { topFields: ['ip'], topN: 1000 });
    expect(ips.top.ip).toHaveLength(expected.ips);
  });
  it('30 万行を数秒で解析できる（ストリーム）', async () => {
    const f = join(dir, 'perf.log');
    py(`
import sys
with open(sys.argv[1], 'w') as fh:
    for i in range(300000):
        fh.write('10.0.%d.%d - - [31/Jan/2026:%02d:%02d:%02d +0000] "GET /p/%d HTTP/1.1" %d %d "-" "ua" 0.%03d\\n' % (i % 200, i % 250, (i // 3600) % 24, (i // 60) % 60, i % 60, i % 500, 200 if i % 20 else 500, i % 9999, i % 1000))`, f);
    const t = Date.now();
    const r = await analyzeLog(readLogLines(f), parseCombinedLog, { topFields: ['path'] });
    expect(r.parsed).toBe(300000);
    expect(r.errors).toBe(15000);
    expect(Date.now() - t).toBeLessThan(20_000);
  });
});
