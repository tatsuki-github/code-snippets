import { describe, expect, it } from 'vitest';
import { parseCsv } from '../scripts/catalog/biz-library/csv';
import { JobQueue } from '../scripts/catalog/biz-library/jobQueue';
import { createAuthorizer } from '../scripts/catalog/biz-library/rbac';
import { parsePageParams } from '../scripts/catalog/biz-library/pagination';
import { validateUpload } from '../scripts/catalog/biz-library/fileValidation';
import { evaluate, type Scope } from '../scripts/catalog/biz-library/ruleExpr';
import { diffJson } from '../scripts/catalog/biz-library/canonicalJson';
import { htmlToText, parseRobots } from '../scripts/catalog/biz-library/scrape';
import { createSseParser, readSse } from '../scripts/catalog/biz-library/sse';
import { validateSchema } from '../scripts/catalog/biz-library/structuredOutput';
import { isValidEmail, renderTemplate } from '../scripts/catalog/biz-library/email';
import { stripeRequest } from '../scripts/catalog/biz-library/stripeApi';
import { env, loadConfig } from '../scripts/catalog/biz-library/envConfig';
import { createLlmCache } from '../scripts/catalog/biz-library/llmCache';
import { diffObjects } from '../scripts/catalog/biz-library/auditDiff';
import { parseJpAmount, parseMoney } from '../scripts/catalog/biz-library/money';

describe('レビューで見つけた不具合の回帰テスト', () => {
  it('csv: 引用符つきの空フィールドだけの行は空行として捨てない', () => {
    expect(parseCsv('a\n""\nb\n')).toEqual([['a'], [''], ['b']]);
    expect(parseCsv('a\n\nb\n')).toEqual([['a'], ['b']]); // 本当の空行は従来どおり読み飛ばす
  });

  it('jobQueue: run が同期的に例外を投げても詰まらず reject される', async () => {
    const q = new JobQueue(1, { retries: 0 });
    await expect(q.add((() => { throw new Error('sync'); }) as () => Promise<never>)).rejects.toThrow('sync');
    await expect(q.add(async () => 'next')).resolves.toBe('next'); // running が戻っていれば後続が動く
    await q.onIdle();
  });

  it('rbac: constructor などの継承プロパティはロールとして扱わない', () => {
    const a = createAuthorizer({ viewer: { permissions: ['post:read'] } });
    expect(() => a.can(['constructor'], 'post:read')).toThrow('unknown role');
    expect(() => a.can(['toString'], 'post:read')).toThrow('unknown role');
  });

  it('pagination: page が大きすぎて offset が安全な整数を超えたら拒否する', () => {
    expect(() => parsePageParams({ page: String(Number.MAX_SAFE_INTEGER), limit: '100' })).toThrow(RangeError);
    expect(parsePageParams({ page: '3', limit: '10' }).offset).toBe(20);
  });

  it('fileValidation: 拡張子のないファイル名 "png" を拡張子とみなさない', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
    const rules = { maxBytes: 1000, allowedMimes: ['image/png'] };
    expect(validateUpload({ name: 'png', size: 16, head: png }, rules)).toEqual({ ok: false, reason: 'extension_mismatch' });
    expect(validateUpload({ name: 'a.PNG', size: 16, head: png }, rules).ok).toBe(true);
  });

  it('ruleExpr: 継承プロパティ名の参照は「確定した値」ではなく未確定／エラーになる', () => {
    const s: Scope = { roots: { case: { a: 1 } }, vars: {}, reads: new Set() };
    const r = evaluate({ ref: 'case.toString' }, s);
    expect(r.known).toBe(false);
    expect(() => evaluate({ ref: 'constructor' }, s)).toThrow('unknown root');
    expect(() => evaluate({ ref: '$constructor' }, s)).toThrow('unbound variable');
  });

  it('canonicalJson.diffJson: toString などのキー名でも追加として扱う', () => {
    expect(diffJson({}, { toString: 1 })).toEqual([{ path: '/toString', op: 'add', after: 1 }]);
  });

  it('scrape: 範囲外の数値文字参照で例外にならない / 空の User-agent が全員に一致しない', () => {
    expect(htmlToText('<p>a&#x110000;b&#99999999999;c &constructor;</p>')).toBe('a&#x110000;b&#99999999999;c &constructor;');
    expect(parseRobots('User-agent:\nDisallow: /\n', 'MyBot').disallow).toEqual([]);
  });

  it('sse: 消費側が途中で止めたら ReadableStream を cancel する', async () => {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(c) { c.enqueue(new TextEncoder().encode('data: 1\n\ndata: 2\n\n')); },
      cancel() { cancelled = true; },
    });
    for await (const m of readSse(stream)) { expect(m.data).toBe('1'); break; }
    expect(cancelled).toBe(true);
    const got: string[] = [];
    const p = createSseParser((m) => got.push(m.data));
    p.push('data: x\n\n');
    expect(got).toEqual(['x']);
  });

  it('structuredOutput: required / properties は継承プロパティを存在とみなさない', () => {
    expect(validateSchema({}, { type: 'object', required: ['toString'] })).toEqual(['$.toString: required']);
    expect(validateSchema({ a: 1 }, { type: 'object', properties: { a: { type: 'number' } }, additionalProperties: false })).toEqual([]);
  });

  it('email: {{constructor}} は未定義変数として拒否 / IDN の TLD(xn--) を許可', () => {
    expect(() => renderTemplate('{{constructor}}', {})).toThrow('missing template variable');
    expect(isValidEmail('user@example.xn--p1ai')).toBe(true);
    expect(isValidEmail('user@example.c')).toBe(false);
  });

  it('stripeApi: パスに .. や // を含む場合は送信しない', async () => {
    const f = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) });
    await expect(stripeRequest('GET', '/v1/customers/../refunds', {}, { apiKey: 'k', fetchImpl: f })).rejects.toThrow('/v1/');
    await expect(stripeRequest('GET', '/v1/customers/cus_1', {}, { apiKey: 'k', fetchImpl: f })).resolves.toEqual({});
  });

  it('envConfig: 安全でない巨大な整数は拒否する', () => {
    expect(() => loadConfig({ N: env.int() }, { N: '99999999999999999999' })).toThrow('too large');
    expect(loadConfig({ N: env.int() }, { N: '42' }).N).toBe(42);
  });

  it('llmCache: Date を含むリクエストは値ごとに別のキーになる', async () => {
    const c = createLlmCache<string>();
    const a = await c.getOrCompute({ at: new Date('2026-01-01') }, async () => 'A');
    const b = await c.getOrCompute({ at: new Date('2027-01-01') }, async () => 'B');
    expect([a.value, b.value]).toEqual(['A', 'B']);
  });

  it('auditDiff: 追加・削除されたオブジェクトの入れ子の機密キーも伏せる', () => {
    const changes = diffObjects({}, { profile: { name: 'x', password: 'secret1', tokens: [{ token: 'abc' }] } });
    expect(JSON.stringify(changes)).not.toContain('secret1');
    expect(JSON.stringify(changes)).not.toContain('abc');
    expect(JSON.stringify(changes)).toContain('"name":"x"');
  });

  it('money: マイナスゼロを返さない', () => {
    expect(Object.is(parseJpAmount('△0'), 0)).toBe(true);
    expect(Object.is(parseMoney('-0', 'JPY').amount, 0)).toBe(true);
    expect(parseJpAmount('△500')).toBe(-500);
  });
});

import { applyWeeklyLimit, buildShifts, calcShift, closingPeriod, hhmm } from '../scripts/catalog/scaffold-library/workHours';
import { createApp, json } from '../scripts/catalog/scaffold-library/httpApp';
import { createMemoryRepository, registerCrud } from '../scripts/catalog/scaffold-library/crudResource';
import { v } from '../scripts/catalog/scaffold-library/validateInput';

describe('scaffold-library のレビュー修正', () => {
  it('closingPeriod: 月末より大きい締め日でも、月をまたいで日が抜けない', () => {
    expect(closingPeriod('2030-03', 30)).toEqual({ from: '2030-03-01', to: '2030-03-30' }); // 2月は28日で締まる
    expect(closingPeriod('2030-04', 30)).toEqual({ from: '2030-03-31', to: '2030-04-30' });
    expect(closingPeriod('2030-03', 20)).toEqual({ from: '2030-02-21', to: '2030-03-20' });
    expect(closingPeriod('2030-01', 20)).toEqual({ from: '2029-12-21', to: '2030-01-20' });
    expect(closingPeriod('2030-02', 0)).toEqual({ from: '2030-02-01', to: '2030-02-28' });
  });

  it('hhmm: 端数の分が 60 にならない', () => {
    expect(hhmm(119.6)).toBe('2:00');
    expect(hhmm(90)).toBe('1:30');
  });

  it('applyWeeklyLimit: 同じ日に2回勤務（中抜け）しても1日8時間は合計で判定する', () => {
    const jst = (d: string, t: string) => new Date(`${d}T${t}:00+09:00`);
    const punches = [
      { kind: 'in' as const, at: jst('2030-03-04', '08:00') }, { kind: 'out' as const, at: jst('2030-03-04', '13:00') }, // 5h
      { kind: 'in' as const, at: jst('2030-03-04', '17:00') }, { kind: 'out' as const, at: jst('2030-03-04', '21:00') }, // 4h
    ];
    const days = applyWeeklyLimit(buildShifts(punches).map((s) => calcShift(s, { breakMinutes: 0 })));
    expect(days.reduce((a, d) => a + d.workMinutes, 0)).toBe(540);
    expect(days.reduce((a, d) => a + d.overtimeMinutes, 0)).toBe(60); // 9h - 8h
  });

  it('crudResource: If-Match の引用符つき ETag 形式 ("3") でも更新できる', async () => {
    const app = createApp();
    registerCrud(app, '/items', { repo: createMemoryRepository<{ id: string; version: number; name: string }>(), createSchema: v.object({ name: v.string() }), updateSchema: v.object({ name: v.string().optional() }), sortable: ['name'] });
    const created = (await (await app.fetch(new Request('http://t/items', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'a' }) }))).json()) as { id: string };
    const res = await app.fetch(new Request(`http://t/items/${created.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', 'if-match': '"1"' }, body: JSON.stringify({ name: 'b' }) }));
    expect(res.status).toBe(200);
    void json;
  });
});
