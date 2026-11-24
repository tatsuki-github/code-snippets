import { describe, expect, it } from 'vitest';
import { extractJsonCandidate, JsonRepairError, parsePartialJson, repairJson } from './llmJson';

describe('repairJson', () => {
  it('正しい JSON はそのまま（修正なし）', () => {
    expect(repairJson('{"a":[1,2,{"b":"c"}]}')).toEqual({ value: { a: [1, 2, { b: 'c' }] }, fixes: [] });
  });
  it('LLM によくある崩れを直す', () => {
    const cases: [string, unknown][] = [
      ['```json\n{"a": 1}\n```', { a: 1 }],
      ['結果は次のとおりです: {"a": 1} 以上です。', { a: 1 }],
      ['{"a": 1, "b": [1, 2,],}', { a: 1, b: [1, 2] }],
      ["{'a': 'it\\'s', 'b': \"say \\\"hi\\\"\"}", { a: "it's", b: 'say "hi"' }],
      ['{name: "x", _id2: 3, $ref: "r"}', { name: 'x', _id2: 3, $ref: 'r' }],
      ['{"a": True, "b": False, "c": None, "d": NaN, "e": -Infinity}', { a: true, b: false, c: null, d: null, e: null }],
      ['{"a": 1 // comment\n, /* block */ "b": 2}', { a: 1, b: 2 }],
      ['{"text": "1 行目\n2 行目"}', { text: '1 行目\n2 行目' }],
      ['{"a": {"b": [1, 2', { a: { b: [1, 2] } }],
      ['{"a": "途中で切れ', { a: '途中で切れ' }],
      ['{"a": 1, "b":', { a: 1 }],
      ['[{"a": 1} {"a": 2}]', [{ a: 1 }, { a: 2 }]],
      ['{"a": 1}}', { a: 1 }],
      ['{"url": "http://x.jp/a//b", "s": "a /* not comment */"}', { url: 'http://x.jp/a//b', s: 'a /* not comment */' }],
      ['{"キー": "値"}', { キー: '値' }],
    ];
    for (const [input, expected] of cases) expect(repairJson(input).value, input).toEqual(expected);
  });
  it('直した内容を記録し、直せないものは例外', () => {
    expect(repairJson("{a: 'x',}").fixes).toEqual(expect.arrayContaining(['キーを引用符で囲んだ', 'シングルクォートを二重引用符に', '末尾のカンマを削除']));
    expect(() => repairJson('{"a": maybe}')).toThrow(JsonRepairError);
    expect(() => repairJson('ただの文章です')).toThrow(JsonRepairError);
  });
  it('extractJsonCandidate は文字列の中の括弧を数えない', () => {
    expect(extractJsonCandidate('前置き {"a": "}"} 後ろ')).toBe('{"a": "}"}');
  });
});

describe('parsePartialJson', () => {
  const doc = '{"title": "週次レポート", "n": 12.5, "ok": true, "tags": ["a", "b"], "sec": [{"h": "売上", "v": null}]}';
  it('どこで切れても例外にならず、最後まで来れば完全な値になる', () => {
    let prev: unknown;
    for (let i = 1; i <= doc.length; i++) {
      const v = parsePartialJson(doc.slice(0, i));
      expect(v === undefined || typeof v === 'object').toBe(true);
      prev = v ?? prev;
    }
    expect(prev).toEqual(JSON.parse(doc));
  });
  it('途中の文字列は途中まで（または捨てる）、途中の数値・語は入れない', () => {
    expect(parsePartialJson('{"title": "週次レポ')).toEqual({ title: '週次レポ' });
    expect(parsePartialJson('{"title": "週次レポ', { partialStrings: false })).toEqual({});
    expect(parsePartialJson('{"a": 1, "b": 12.')).toEqual({ a: 1 });
    expect(parsePartialJson('{"a": tr')).toEqual({});
    expect(parsePartialJson('{"a": [1, 2')).toEqual({ a: [1, 2] });
    expect(parsePartialJson('{"a": "x\\')).toEqual({ a: 'x' });
    expect(parsePartialJson('{"a": "\\u30')).toEqual({ a: '' });
    expect(parsePartialJson('')).toBeUndefined();
  });
});
