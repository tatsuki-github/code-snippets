import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { divider, escapeSlack, fields, header, linkButton, postToSlack, section, SlackError } from '../scripts/catalog/biz-library/slack';
import { LineApiError, pushText, replyText, splitLineText, textEvents } from '../scripts/catalog/biz-library/lineBot';
import { createPoliteFetcher, extractLinks, htmlToText, isAllowedByRobots, parseRobots } from '../scripts/catalog/biz-library/scrape';

type F = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
const recorder = (status = 200) => {
  const calls: { url: string; init: { method: string; headers: Record<string, string>; body: string } }[] = [];
  const f: F = async (url, init) => (calls.push({ url, init }), { ok: status < 400, status, text: async () => 'body' });
  return { calls, f };
};

describe('slack', () => {
  it('mrkdwn エスケープ（@channel 等の特殊メンション無効化）', () => {
    expect(escapeSlack('<!channel> & <@U1>')).toBe('&lt;!channel&gt; &amp; &lt;@U1&gt;');
  });
  it('Block Kit 部品は文字数上限で切り詰める', () => {
    expect((header('a'.repeat(300)).text as { text: string }).text).toHaveLength(150);
    expect((section('b'.repeat(5000)).text as { text: string }).text).toHaveLength(3000);
    expect(fields(Array.from({ length: 20 }, (_, i) => [`k${i}`, '<v>'] as [string, string])).fields).toHaveLength(10);
    expect(JSON.stringify(fields([['k', '<v>']]))).toContain('&lt;v&gt;');
    expect(divider()).toEqual({ type: 'divider' });
    expect(() => linkButton('x', 'javascript:alert(1)')).toThrow();
  });
  it('Webhook: https://hooks.slack.com のみ送信、blocks は 50 個まで、HTTP エラーは SlackError', async () => {
    const r = recorder();
    await postToSlack('https://hooks.slack.com/services/T/B/X', { text: 'hi', blocks: [divider()] }, r.f);
    expect(r.calls[0]!.init.method).toBe('POST');
    expect(JSON.parse(r.calls[0]!.init.body)).toEqual({ text: 'hi', blocks: [{ type: 'divider' }] });
    for (const bad of ['http://hooks.slack.com/x', 'https://evil.example.com/x', 'https://hooks.slack.com.evil.com/x', 'https://169.254.169.254/', 'not a url']) await expect(postToSlack(bad, { text: 'x' }, r.f)).rejects.toThrow();
    await expect(postToSlack('https://hooks.slack.com/x', { text: 'x', blocks: Array(51).fill(divider()) }, r.f)).rejects.toThrow(/too many/);
    await expect(postToSlack('https://hooks.slack.com/x', { text: 'x' }, recorder(404).f)).rejects.toBeInstanceOf(SlackError);
    expect(r.calls).toHaveLength(1);
  });
});

describe('lineBot', () => {
  it('textEvents: テキストメッセージで replyToken があるものだけ', () => {
    const body = { events: [{ type: 'message', replyToken: 'r1', message: { type: 'text', id: '1', text: 'hi' } }, { type: 'message', replyToken: 'r2', message: { type: 'image', id: '2' } }, { type: 'follow', replyToken: 'r3' }, { type: 'message', message: { type: 'text', id: '3', text: 'x' } }] };
    expect(textEvents(body).map((e) => e.replyToken)).toEqual(['r1']);
    expect(textEvents({})).toEqual([]);
  });
  it('splitLineText: 5000 文字以内・全文字を保持・改行や文末で分割', () => {
    expect(splitLineText('短い')).toEqual([{ type: 'text', text: '短い' }]);
    expect(splitLineText('')).toEqual([]);
    const long = Array.from({ length: 700 }, (_, i) => `これは${i}番目の文です。`).join('');
    const parts = splitLineText(long, 1000);
    expect(parts.every((p) => [...p.text].length <= 1000)).toBe(true);
    expect(parts.map((p) => p.text).join('')).toBe(long);
    expect(parts.slice(0, -1).every((p) => p.text.endsWith('。'))).toBe(true);
    const lines = Array.from({ length: 300 }, (_, i) => `行${i}`).join('\n');
    expect(splitLineText(lines, 500).map((p) => p.text).join('\n')).toBe(lines);
    const emoji = '😀'.repeat(6000);
    const e = splitLineText(emoji);
    expect(e.map((p) => p.text).join('')).toBe(emoji);
    expect(e.every((p) => p.text.length <= 5000)).toBe(true);
    expect(splitLineText('abc😀def', 4).map((p) => p.text)).toEqual(['abc', '😀de', 'f']);
    expect(() => splitLineText('x', 0)).toThrow(RangeError);
    expect(() => splitLineText('😀', 1)).toThrow(RangeError);
    const noBreak = 'あ'.repeat(12000);
    expect(splitLineText(noBreak).map((p) => p.text).join('')).toBe(noBreak);
  });
  it('reply / push: エンドポイント・認証ヘッダー・5 件制限・リトライキー・エラー', async () => {
    const r = recorder();
    await replyText('tok', 'あ'.repeat(30000), 'TOKEN', r.f);
    expect(r.calls[0]!.url).toBe('https://api.line.me/v2/bot/message/reply');
    expect(r.calls[0]!.init.headers.Authorization).toBe('Bearer TOKEN');
    const sent = JSON.parse(r.calls[0]!.init.body);
    expect(sent.replyToken).toBe('tok');
    expect(sent.messages).toHaveLength(5);
    await pushText('U1', 'hi', 'TOKEN', { f: r.f, retryKey: '123e4567-e89b-12d3-a456-426614174000' });
    expect(r.calls[1]!.url).toBe('https://api.line.me/v2/bot/message/push');
    expect(r.calls[1]!.init.headers['X-Line-Retry-Key']).toBe('123e4567-e89b-12d3-a456-426614174000');
    await expect(replyText('t', 'x', 'T', recorder(400).f)).rejects.toBeInstanceOf(LineApiError);
  });
});

describe('Google Apps Script (gasSheets.js)', () => {
  const src = readFileSync(join(__dirname, '../scripts/catalog/biz-library/gasSheets.js'), 'utf8');
  type Sheet = ReturnType<typeof makeSheet>;
  const makeSheet = (values: unknown[][]) => ({ rows: values, getDataRange: () => ({ getValues: () => values }), getLastColumn: () => values[0]!.length, getRange: () => ({ getValues: () => [values[0]] }), appendRow: (r: unknown[]) => void values.push(r) });
  const load = (sheet: Sheet | null, props: Record<string, string>) => {
    const sleeps: number[] = [];
    const locks = { waits: 0, releases: 0 };
    const g = {
      LockService: { getScriptLock: () => ({ waitLock: () => locks.waits++, releaseLock: () => locks.releases++ }) },
      Utilities: { sleep: (ms: number) => sleeps.push(ms) },
      ContentService: { createTextOutput: (t: string) => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
      PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] }) },
      SpreadsheetApp: { getActive: () => ({ getSheetByName: () => sheet }) },
      console: { error() {} },
    };
    const fn = new Function(...Object.keys(g), `${src}\nreturn { readTable_, appendRow_, withRetry_, doPost };`);
    return { api: fn(...Object.values(g)) as Record<string, (...a: never[]) => unknown>, sleeps, locks };
  };
  it('readTable_: ヘッダーをキーにしたオブジェクト配列（空行は除外）', () => {
    const { api } = load(null, {});
    expect(api.readTable_(makeSheet([['名前', '年齢'], ['山田', 30], ['', ''], ['佐藤', 25]]) as never)).toEqual([{ 名前: '山田', 年齢: 30 }, { 名前: '佐藤', 年齢: 25 }]);
    expect(api.readTable_(makeSheet([['a']]) as never)).toEqual([]);
  });
  it('appendRow_: ヘッダー順に並べ、未指定列は空、ロックを必ず解放', () => {
    const sheet = makeSheet([['名前', 'メール', '備考']]);
    const { api, locks } = load(sheet, {});
    api.appendRow_(sheet as never, { メール: 'a@b.com', 名前: '山田', 余計: 'x' } as never);
    expect(sheet.rows[1]).toEqual(['山田', 'a@b.com', '']);
    expect(locks).toEqual({ waits: 1, releases: 1 });
    const broken = { ...sheet, appendRow: () => { throw new Error('quota'); } };
    expect(() => api.appendRow_(broken as never, {} as never)).toThrow('quota');
    expect(locks.releases).toBe(2);
  });
  it('withRetry_: 指数バックオフで再試行し、上限で例外', () => {
    const { api, sleeps } = load(null, {});
    let n = 0;
    expect(api.withRetry_((() => { if (++n < 3) throw new Error('x'); return 'ok'; }) as never)).toBe('ok');
    expect(sleeps).toEqual([500, 1000]);
    expect(() => api.withRetry_((() => { throw new Error('always'); }) as never, 1 as never)).toThrow('always');
  });
  it('doPost: トークン不一致・不正本文・正常系', () => {
    const sheet = makeSheet([['名前']]);
    const { api } = load(sheet, { API_TOKEN: 'secret', SHEET_NAME: 's' });
    const post = (body: unknown) => JSON.parse((api.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } } as never) as { t: string }).t);
    expect(post({ token: 'wrong', record: { 名前: 'x' } })).toEqual({ ok: false, error: 'unauthorized' });
    expect(post({ record: { 名前: 'x' } })).toEqual({ ok: false, error: 'unauthorized' });
    expect(post({ token: 'secret' })).toEqual({ ok: false, error: 'record is required' });
    expect(post('not json')).toEqual({ ok: false, error: 'internal error' });
    expect(post({ token: 'secret', record: { 名前: '山田' } })).toEqual({ ok: true });
    expect(sheet.rows[1]).toEqual(['山田']);
    const noSheet = load(null, { API_TOKEN: 'secret', SHEET_NAME: 's' }).api;
    expect(JSON.parse((noSheet.doPost({ postData: { contents: JSON.stringify({ token: 'secret', record: {} }) } } as never) as { t: string }).t).error).toBe('sheet not found');
  });
});

describe('scrape', () => {
  const robotsTxt = `
User-agent: *
Disallow: /private/
Disallow: /*.pdf$
Allow: /private/public/
Crawl-delay: 5

User-agent: BadBot
Disallow: /

# comment
User-agent: MyCrawler
User-agent: Other
Disallow: /admin
Allow: /admin/help
`;
  it('robots.txt: 最長一致・Allow 優先・ワイルドカード・UA 別グループ', () => {
    const star = parseRobots(robotsTxt, 'SomeBrowser/1.0');
    expect(star.crawlDelaySec).toBe(5);
    expect(isAllowedByRobots(star, '/')).toBe(true);
    expect(isAllowedByRobots(star, '/private/secret')).toBe(false);
    expect(isAllowedByRobots(star, '/private/public/x')).toBe(true);
    expect(isAllowedByRobots(star, '/files/a.pdf')).toBe(false);
    expect(isAllowedByRobots(star, '/files/a.pdf?x=1')).toBe(true);
    expect(isAllowedByRobots(star, '/files/a.pdfx')).toBe(true);
    expect(isAllowedByRobots(parseRobots(robotsTxt, 'BadBot/2'), '/anything')).toBe(false);
    const mine = parseRobots(robotsTxt, 'mycrawler/1.0');
    expect(isAllowedByRobots(mine, '/admin')).toBe(false);
    expect(isAllowedByRobots(mine, '/admin/help')).toBe(true);
    expect(isAllowedByRobots(mine, '/private/x')).toBe(true); // 専用グループがあれば * は適用されない
    expect(isAllowedByRobots(parseRobots('', 'x'), '/anything')).toBe(true);
    expect(isAllowedByRobots(parseRobots('User-agent: *\nDisallow:', 'x'), '/a')).toBe(true); // 空の Disallow は全許可
    const wild = parseRobots('User-agent: *\nDisallow: /a*b*c$\nDisallow: /*?session=', 'x');
    expect(isAllowedByRobots(wild, '/aXXbYYc')).toBe(false);
    expect(isAllowedByRobots(wild, '/aXXbYYcZ')).toBe(true);
    expect(isAllowedByRobots(wild, '/page?session=2')).toBe(false);
    expect(isAllowedByRobots(wild, '/page?x=1&session=2')).toBe(true); // ?session= の連続一致のみがルール対象
  });
  const res = (status: number, body = 'ok', headers: Record<string, string> = {}) => ({ ok: status < 400, status, headers: { get: (n: string) => headers[n.toLowerCase()] ?? null }, text: async () => body });
  it('丁寧なフェッチャー: ホスト単位の間隔、5xx/429 の再試行、4xx は即失敗、サイズ上限', async () => {
    let t = 0;
    const sleeps: number[] = [];
    const sleep = async (ms: number) => { sleeps.push(ms); t += ms; };
    const seq = [res(503), res(200, 'A'), res(200, 'B'), res(404), res(200, 'x'.repeat(50), { 'content-length': '50' })];
    const urls: string[] = [];
    const f = createPoliteFetcher({ userAgent: 'T/1', minIntervalMs: 1000, retries: 2, sleep, now: () => t, maxBytes: 20, fetchImpl: async (u, init) => { urls.push(u); expect(init.headers['User-Agent']).toBe('T/1'); return seq.shift()!; } });
    expect(await f.get('https://a.example/1')).toBe('A'); // 503 → 1000ms 待って再試行
    expect(await f.get('https://a.example/2')).toBe('B');
    expect(sleeps[0]).toBe(1000); // 再試行の待機
    expect(sleeps.some((s) => s > 0 && s <= 1000)).toBe(true); // 同一ホストの間隔待ち
    await expect(f.get('https://a.example/3')).rejects.toThrow('HTTP 404');
    await expect(f.get('https://a.example/4')).rejects.toThrow(/too large/);
    expect(urls).toEqual(['https://a.example/1', 'https://a.example/1', 'https://a.example/2', 'https://a.example/3', 'https://a.example/4']);
  });
  it('再試行を使い切ると失敗し、同時呼び出しは直列化される', async () => {
    const f = createPoliteFetcher({ userAgent: 'T', retries: 1, minIntervalMs: 0, sleep: async () => {}, fetchImpl: async () => res(500) });
    await expect(f.get('https://a.example/')).rejects.toThrow('HTTP 500');
    let active = 0, maxActive = 0;
    const g = createPoliteFetcher({ userAgent: 'T', minIntervalMs: 0, sleep: async () => {}, fetchImpl: async () => { active++; maxActive = Math.max(maxActive, active); await new Promise((r) => setTimeout(r, 5)); active--; return res(200); } });
    await Promise.all([g.get('https://h.example/1'), g.get('https://h.example/2'), g.get('https://h.example/3')]);
    expect(maxActive).toBe(1);
  });
  it('htmlToText: script/style/コメント除去・エンティティ・改行', () => {
    const html = '<html><head><style>p{color:red}</style><script>alert("x < y")</script></head><body><!-- hidden --><h1>見出し</h1><p>A &amp; B&nbsp;&lt;C&gt; &#12354; &#x3044;</p><ul><li>1</li><li>2</li></ul><noscript>no</noscript></body></html>';
    expect(htmlToText(html)).toBe('見出し\nA & B <C> あ い\n1\n2');
    expect(htmlToText('<p>a</p><p>b</p>')).toBe('a\nb');
    expect(htmlToText('x &unknown; y')).toBe('x &unknown; y');
  });
  it('壊れた HTML・悪意ある robots パターンでも入力長に比例する時間で終わる（二乗/指数時間にならない）', () => {
    const N = 60000;
    const slow = (f: () => unknown) => {
      const t0 = performance.now();
      f();
      expect(performance.now() - t0).toBeLessThan(1000);
    };
    slow(() => htmlToText('<script '.repeat(N / 8)));
    slow(() => htmlToText('<!--'.repeat(N / 4)));
    slow(() => htmlToText('<'.repeat(N)));
    slow(() => htmlToText('<a '.repeat(N / 3)));
    slow(() => extractLinks('<a '.repeat(N / 3), 'https://x.example/'));
    slow(() => extractLinks('<a href='.repeat(N / 8), 'https://x.example/'));
    slow(() => isAllowedByRobots(parseRobots(`User-agent: *\nDisallow: /${'*a'.repeat(40)}b`, 'x'), '/' + 'a'.repeat(5000)));
    expect(htmlToText('1 < 2 and 3 > 2')).toBe('1 < 2 and 3 > 2');
    expect(htmlToText('a<br>b<p>c</p>d')).toBe('a\nb c\nd');
    expect(htmlToText('前<!-- 閉じない')).toBe('前');
    expect(htmlToText('<script>未終了 alert(1)')).toBe('');
  });
  it('extractLinks: 相対→絶対・重複/フラグメント除去・非 http スキーム除外・同一オリジン', () => {
    const html = `<a href="/a#top">A</a><a href='b?x=1'>B</a><a href=c>C</a><a href="https://other.example/z">Z</a><a href="javascript:alert(1)">J</a><a href="mailto:a@b.c">M</a><a href="/a">dup</a><a name="x">no href</a><a href="/q?a=1&amp;b=2">Q</a>`;
    expect(extractLinks(html, 'https://site.example/dir/page')).toEqual(['https://site.example/a', 'https://site.example/dir/b?x=1', 'https://site.example/dir/c', 'https://other.example/z', 'https://site.example/q?a=1&b=2']);
    expect(extractLinks(html, 'https://site.example/dir/page', { sameOrigin: true })).not.toContain('https://other.example/z');
  });
});
