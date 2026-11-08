import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { buildWhere, facetCounts, parseSearch, type Spec } from '../scripts/catalog/biz-library/facetSearch';

const spec: Spec = {
  maker: { type: 'enum', column: 'maker', max: 5 },
  body: { type: 'enum', column: 'body' },
  price: { type: 'range', column: 'price', min: 0, max: 100_000_000, integer: true },
  year: { type: 'range', column: 'year', integer: true },
  hybrid: { type: 'boolean', column: 'hybrid' },
  q: { type: 'text', columns: ['maker', 'model'] },
};
const mk = () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE cars (id INTEGER PRIMARY KEY, maker TEXT, model TEXT, body TEXT, price INTEGER, year INTEGER, hybrid INTEGER, active INTEGER)');
  const rows: [string, string, string, number, number, number, number][] = [
    ['toyota', 'プリウス', 'sedan', 1_200_000, 2019, 1, 1], ['toyota', 'アクア', 'compact', 800_000, 2017, 1, 1], ['toyota', 'ハリアー', 'suv', 3_000_000, 2021, 0, 1],
    ['honda', 'フィット', 'compact', 900_000, 2018, 1, 1], ['honda', 'ヴェゼル', 'suv', 2_000_000, 2020, 0, 1], ['honda', 'N-BOX', 'kei', 700_000, 2016, 0, 0],
    ['mazda', 'ロードスター', 'sports', 2_500_000, 2022, 0, 1],
  ];
  for (const r of rows) db.prepare('INSERT INTO cars (maker, model, body, price, year, hybrid, active) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...r);
  const run = (sql: string, ...args: (string | number)[]) => db.prepare(sql).all(...args) as Record<string, unknown>[];
  return { db, run };
};
const q = (s: string) => parseSearch(new URLSearchParams(s), spec);
const base = { sql: 'active = 1', args: [] as (string | number)[] };

describe('parseSearch', () => {
  it('複数選択・範囲・真偽・キーワード', () => {
    const r = q('maker=toyota&maker=honda&maker=toyota&price_min=500000&price_max=1500000&hybrid=1&q=プリウス');
    expect(r.errors).toEqual([]);
    expect(r.filters).toEqual({ maker: ['toyota', 'honda'], price: { min: 500000, max: 1500000 }, hybrid: true, q: 'プリウス' });
    expect(q('maker=toyota,honda').filters.maker).toEqual(['toyota', 'honda']); // カンマ区切りも可
    expect(q('').filters).toEqual({});
    expect(q('hybrid=0').filters).toEqual({}); // false は「条件なし」
  });
  it('定義にない項目は無視。オブジェクト風の入力で prototype を汚染しない', () => {
    expect(q('evil=1&__proto__=x&constructor=y&price_min=1').filters).toEqual({ price: { min: 1 } });
    const r = parseSearch({ maker: ['toyota'], __proto__: 'x' } as never, spec);
    expect(r.filters).toEqual({ maker: ['toyota'] });
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
  it('値の誤りは errors に集める(数値でない・範囲外・小数・上限が下限未満・選択数・長さ)', () => {
    for (const bad of ['price_min=abc', 'price_max=-5', 'price_max=1e3', 'price_min=1.5', 'price_min=200&price_max=100', 'price_max=999999999999', 'hybrid=maybe', `maker=${'x'.repeat(101)}`, `q=${'あ'.repeat(101)}`, 'maker=a&maker=b&maker=c&maker=d&maker=e&maker=f', 'year_min=2020.5']) {
      expect(q(bad).errors.length, bad).toBeGreaterThan(0);
      expect(Object.keys(q(bad).filters).length === 0 || !bad.startsWith('price_min=abc')).toBe(true);
    }
    expect(q('price_min=&price_max=').filters).toEqual({}); // 空は未指定
    expect(q('price_min=0').filters).toEqual({ price: { min: 0 } });
  });
});

describe('text の normalize', () => {
  it('検索語を保存形式にそろえてから条件にする(ひらがな → カタカナなど)', () => {
    const toKata = (s: string) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60)).normalize('NFKC');
    const sp: Spec = { q: { type: 'text', columns: ['model'], normalize: toKata } };
    expect(parseSearch(new URLSearchParams('q=ぷりうす'), sp).filters).toEqual({ q: 'プリウス' });
    expect(parseSearch(new URLSearchParams('q=ｱｸｱ'), sp).filters).toEqual({ q: 'アクア' });
    expect(parseSearch(new URLSearchParams('q=abc'), spec).filters).toEqual({ q: 'abc' }); // 指定が無ければ NFKC だけ
    // 空白を取り除く正規化関数でも、語ごとに適用するので複数語の AND が崩れない
    const strip: Spec = { q: { type: 'text', columns: ['model'], normalize: (w) => w.replace(/\s+/g, '').toLowerCase() } };
    expect(parseSearch(new URLSearchParams('q=Honda%20%20White'), strip).filters).toEqual({ q: 'honda white' });
    expect(parseSearch(new URLSearchParams('q=%20%20'), strip).filters).toEqual({});
  });
});

describe('buildWhere', () => {
  it('条件が無ければ 1 = 1。複数条件は AND。値はすべてプレースホルダー', () => {
    expect(buildWhere({}, spec)).toEqual({ sql: '1 = 1', args: [] });
    const w = buildWhere(q('maker=toyota&maker=honda&price_max=1500000&hybrid=1').filters, spec, { base });
    expect(w.sql).toBe('(active = 1) AND maker IN (?, ?) AND price <= ? AND hybrid = 1');
    expect(w.args).toEqual(['toyota', 'honda', 1500000]);
  });
  it('検索結果が条件どおり(件数の突き合わせ)', () => {
    const { run } = mk();
    const count = (s: string) => { const w = buildWhere(q(s).filters, spec, { base }); return Number(run(`SELECT COUNT(*) AS n FROM cars WHERE ${w.sql}`, ...w.args)[0]!.n); };
    expect(count('')).toBe(6); // 非公開(N-BOX)は base で除外
    expect(count('maker=toyota')).toBe(3);
    expect(count('maker=toyota&maker=mazda')).toBe(4);
    expect(count('price_min=900000&price_max=2000000')).toBe(3);
    expect(count('hybrid=1')).toBe(3);
    expect(count('maker=toyota&hybrid=1&price_max=1000000')).toBe(1);
    expect(count('q=プリウス')).toBe(1);
    expect(count('q=トヨタ')).toBe(0); // 日本語のメーカー名は別の列に持つ設計が必要
    expect(count('year_min=2020')).toBe(3);
  });
  it('インジェクション: 値に SQL を入れても、LIKE の % や _ を入れても、意図した動きになる', () => {
    const { db, run } = mk();
    const count = (s: string) => { const w = buildWhere(q(s).filters, spec, { base }); return Number(run(`SELECT COUNT(*) AS n FROM cars WHERE ${w.sql}`, ...w.args)[0]!.n); };
    expect(count("maker=toyota' OR '1'='1")).toBe(0);
    expect(count("q=x'; DROP TABLE cars;--")).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM cars').get()).toEqual({ n: 7 });
    expect(count('q=%')).toBe(0); // % は文字として扱う(全件一致にならない)
    expect(count('q=_')).toBe(0);
    expect(count('q=N-BOX')).toBe(0); // 非公開は検索に出ない
    expect(count('q=ホンダ&maker=honda')).toBe(0);
  });
  it('キーワードは空白区切りで AND、語数は 5 まで', () => {
    const { run } = mk();
    const count = (s: string) => { const w = buildWhere(q(s).filters, spec, { base }); return Number(run(`SELECT COUNT(*) AS n FROM cars WHERE ${w.sql}`, ...w.args)[0]!.n); };
    expect(count('q=toyota アクア')).toBe(1);
    expect(count('q=toyota ホンダ')).toBe(0);
    expect(buildWhere(q('q=a b c d e f g').filters, spec).args).toHaveLength(5 * 2);
  });
  it('列名が不正な定義は例外(定義はコードで固定し、利用者入力から作らない)', () => {
    const bad: Spec = { x: { type: 'enum', column: 'a; DROP TABLE cars' } };
    expect(() => buildWhere({ x: ['1'] }, bad)).toThrow(RangeError);
    expect(() => buildWhere({ q: 'a' }, { q: { type: 'text', columns: ['ok', 'bad col'] } })).toThrow(RangeError);
    expect(buildWhere({ unknown: ['1'] } as never, spec)).toEqual({ sql: '1 = 1', args: [] }); // 定義にない項目は条件にならない
  });
});

describe('facetCounts', () => {
  it('他の条件を保ったまま項目別に数える。選択中の項目は自身の条件を除いて数える', () => {
    const { run } = mk();
    const f = q('maker=toyota&body=compact');
    const c = facetCounts(run, 'cars', f.filters, spec, ['maker', 'body'], { base });
    // メーカーの件数: 「ボディ=compact」だけで数える → トヨタ 1(アクア)・ホンダ 1(フィット)(トヨタを選んでいても、ホンダに切り替えられる)
    expect(c.maker).toEqual([{ value: 'honda', count: 1 }, { value: 'toyota', count: 1 }]);
    // ボディの件数: 「メーカー=トヨタ」だけで数える → セダン・コンパクト・SUV が各 1
    expect(c.body).toEqual([{ value: 'compact', count: 1 }, { value: 'sedan', count: 1 }, { value: 'suv', count: 1 }]);
  });
  it('範囲項目は現在の絞り込みでの最小・最大。該当なしは null', () => {
    const { run } = mk();
    expect(facetCounts(run, 'cars', q('maker=toyota').filters, spec, ['price'], { base }).price).toEqual({ min: 800_000, max: 3_000_000 });
    expect(facetCounts(run, 'cars', q('maker=mazda').filters, spec, ['year'], { base }).year).toEqual({ min: 2022, max: 2022 });
    expect(facetCounts(run, 'cars', q('maker=mazda&price_max=1000000').filters, spec, ['year'], { base }).year).toEqual({ min: null, max: null }); // 該当なし
  });
  it('件数が全体の絞り込み結果と整合する(各項目の件数の合計 = その項目以外の条件での件数)', () => {
    const { run } = mk();
    const f = q('hybrid=1&price_max=2000000');
    const c = facetCounts(run, 'cars', f.filters, spec, ['maker']);
    const total = Number(run(`SELECT COUNT(*) AS n FROM cars WHERE ${buildWhere(f.filters, spec, { exclude: 'maker' }).sql}`, ...buildWhere(f.filters, spec, { exclude: 'maker' }).args)[0]!.n);
    expect((c.maker as { count: number }[]).reduce((s, x) => s + x.count, 0)).toBe(total);
  });
  it('NULL の候補は数えない。件数の上限。enum/range 以外・未定義の項目は例外', () => {
    const { db, run } = mk();
    db.exec("INSERT INTO cars (maker, model, body, price, year, hybrid, active) VALUES (NULL, 'x', 'sedan', 1, 2000, 0, 1)");
    expect((facetCounts(run, 'cars', {}, spec, ['maker']).maker as { value: string }[]).map((x) => x.value)).not.toContain('null');
    expect(facetCounts(run, 'cars', {}, spec, ['maker'], { limit: 1 }).maker).toHaveLength(1);
    expect(() => facetCounts(run, 'cars', {}, spec, ['hybrid'])).toThrow(RangeError);
    expect(() => facetCounts(run, 'cars', {}, spec, ['nope'])).toThrow(RangeError);
    expect(() => facetCounts(run, 'cars; DROP TABLE cars', {}, spec, ['maker'])).toThrow(RangeError);
  });
});
