import { describe, expect, it } from 'vitest';
import { IcuSyntaxError, checkMessages, flattenMessages, formatIssues, parseIcu, shouldFail } from './messageKeysCheck';

const args = (m: string) => Object.fromEntries(parseIcu(m).args);
const codes = (issues: { code: string; key: string; locale: string }[]) => issues.map((i) => `${i.locale}:${i.key}:${i.code}`);

describe('parseIcu', () => {
  it('単純な引数・書式つきの引数・分岐の中の引数を拾う', () => {
    expect(args('こんにちは {name}')).toEqual({ name: 'string' });
    expect(args('{price, number, ::currency/JPY} / {d, date, short} {t, time}')).toEqual({ price: 'number', d: 'date', t: 'time' });
    expect(args('{count, plural, =0 {なし} other {# 件（{user} さん）}}')).toEqual({ count: 'plural', user: 'string' });
    expect(args('{g, select, female {彼女} male {彼} other {{who}}}')).toEqual({ g: 'select', who: 'string' });
    expect(args('{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}')).toEqual({ n: 'selectordinal' });
  });
  it('offset と =N の分岐を読める', () => {
    expect(args('{c, plural, offset:1 =0 {誰も} =1 {{name}} other {{name} ほか # 人}}')).toEqual({ c: 'plural', name: 'string' });
  });
  it("アポストロフィで囲んだ '{…}' は引数にしない。'' は ' そのもの", () => {
    expect(args("'{name}' は文字、{real} は引数")).toEqual({ real: 'string' });
    expect(args("It''s {name}")).toEqual({ name: 'string' });
    expect(args("I'm {name}")).toEqual({ name: 'string' });
  });
  it('タグを拾い、入れ子・自己終了も扱う', () => {
    expect(parseIcu('<b>太字<i>斜体</i></b> と <br/>').tags).toEqual(['b', 'br', 'i']);
    expect(parseIcu('1 < 2 で a<b ではない').tags).toEqual([]);
  });
  it('構文の誤りは IcuSyntaxError', () => {
    for (const bad of ['{name', 'name}', '{count, plural, one {1}}', '{x, money}', '<b>閉じない', '<b>x</i>', '{c, plural, one {a} one {b} other {c}}', '{}']) {
      expect(() => parseIcu(bad), bad).toThrow(IcuSyntaxError);
    }
  });
});

describe('flattenMessages', () => {
  it('名前空間を . で連結し、配列や数値・. を含むキーを指摘する', () => {
    const f = flattenMessages({ A: { b: 'x', c: { d: 'y' } }, list: ['a'], n: 1, 'a.b': 'z' }, 'ja');
    expect([...f.leaves.keys()]).toEqual(['A.b', 'A.c.d']);
    expect([...f.namespaces]).toEqual(['A', 'A.c']);
    expect(codes(f.issues)).toEqual(['ja:list:type-mismatch', 'ja:n:type-mismatch', 'ja:a.b:invalid-key']);
  });
});

describe('checkMessages', () => {
  it('揃っていれば何も出さない（en の plural に one が増えるのは問題にしない）', () => {
    const ja = { Home: { title: 'ようこそ、{name}さん', unread: '{count, plural, =0 {未読はありません} other {未読が #件あります}}', terms: '<link>利用規約</link>に同意する' } };
    const en = { Home: { title: 'Welcome, {name}', unread: '{count, plural, =0 {No unread} one {# unread} other {# unread}}', terms: 'Accept the <link>terms</link>' } };
    expect(checkMessages({ ja, en })).toEqual([]);
  });

  it('不足・余分・取り違え・プレースホルダー・タグの違いを出す', () => {
    const issues = checkMessages({
      ja: { A: { hello: 'こんにちは {name}', count: '{n, plural, other {# 件}}', link: '<a>規約</a>', only: 'ja だけ', ns: 'x' }, B: { x: 'x' } },
      en: { A: { hello: 'Hello {nmae}', count: '{n} items', link: 'terms', extra: 'unused', ns: { y: 'y' } }, B: { x: 'x' } },
    });
    expect(codes(issues)).toEqual([
      'en:A.ns:type-mismatch',
      'en:A.only:missing',
      'en:A.count:placeholder-mismatch',
      'en:A.hello:placeholder-mismatch',
      'en:A.link:tag-mismatch',
      'en:A.extra:extra',
    ]);
    const hello = issues.find((i) => i.key === 'A.hello')!;
    expect(hello.message).toContain('不足: {name}');
    expect(hello.message).toContain('余分: {nmae}');
    expect(issues.find((i) => i.key === 'A.count')!.message).toContain('n（plural → string）');
    expect(issues.find((i) => i.code === 'extra')!.severity).toBe('warning');
  });

  it('構文の誤りは、どの言語でも出し、プレースホルダーの比較からは外す', () => {
    const issues = checkMessages({ ja: { a: '{name' }, en: { a: '{name}' } });
    expect(codes(issues)).toEqual(['ja:a:syntax']);
  });

  it('baseLocale・ignore・allowEmpty', () => {
    const catalogs = { en: { a: 'A', Legal: { tos: 'long text' } }, ja: { a: '' } };
    expect(codes(checkMessages(catalogs, { baseLocale: 'en' }))).toEqual(['ja:Legal.tos:missing', 'ja:a:empty']);
    expect(checkMessages(catalogs, { baseLocale: 'en', ignore: ['Legal'], allowEmpty: true })).toEqual([]);
    expect(() => checkMessages(catalogs, { baseLocale: 'fr' })).toThrow(/fr/);
  });

  it('3 言語以上でも基準と 1 つずつ比べる', () => {
    const issues = checkMessages({ ja: { a: '{x}', b: 'b' }, en: { a: '{x}', b: 'b' }, ko: { a: '{y}' } });
    expect(codes(issues)).toEqual(['ko:b:missing', 'ko:a:placeholder-mismatch']);
  });
});

describe('formatIssues / shouldFail', () => {
  it('一覧と件数を出し、警告だけなら strict のときだけ落とす', () => {
    const warnOnly = checkMessages({ ja: { a: 'a' }, en: { a: 'a', b: 'b' } });
    expect(formatIssues(warnOnly)).toContain('エラー 0 件・警告 1 件');
    expect(shouldFail(warnOnly)).toBe(false);
    expect(shouldFail(warnOnly, true)).toBe(true);
    expect(formatIssues([])).toBe('メッセージの食い違いはありません。');
  });
});
