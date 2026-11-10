
import { describe, expect, it } from 'vitest';
import { decodeShiftJis, encodeShiftJis, parseCsv, parseCsvObjects, stringifyCsv } from './csv';

describe('csv', () => {
  it('RFC 4180: 引用符・改行・エスケープ・BOM・各種改行コード', () => {
    expect(parseCsv('a,b,c\r\n1,2,3\r\n')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a,b\r1,2\r')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('﻿a,b\n')).toEqual([['a', 'b']]);
    expect(parseCsv('"a,b","c""d","e\nf"\n')).toEqual([['a,b', 'c"d', 'e\nf']]);
    expect(parseCsv('a,,c\n,,\n')).toEqual([['a', '', 'c'], ['', '', '']]);
    expect(parseCsv('a,\n')).toEqual([['a', '']]);
    expect(parseCsv('"",x\n')).toEqual([['', 'x']]);
    expect(parseCsv('a\n\nb\n')).toEqual([['a'], ['b']]);
    expect(parseCsv('a\n\nb\n', { skipEmptyLines: false })).toEqual([['a'], [''], ['b']]);
    expect(parseCsv('a\tb\n', { delimiter: '\t' })).toEqual([['a', 'b']]);
    expect(parseCsv('')).toEqual([]);
  });
  it('不正な CSV はエラー（黙って壊れたデータを取り込まない）', () => {
    expect(() => parseCsv('a,"b\n')).toThrow(/unterminated/);
    expect(() => parseCsv('a', { delimiter: '"' })).toThrow();
    expect(() => parseCsv('1\n2\n3\n', { maxRows: 2 })).toThrow(/too many/);
    expect(() => parseCsvObjects('a,b\n1\n')).toThrow(/row 2/);
    expect(() => parseCsvObjects('a,a\n1,2\n')).toThrow(/duplicate/);
    expect(parseCsvObjects('名前,メモ\n山田,"x\ny"\n')).toEqual([{ 名前: '山田', メモ: 'x\ny' }]);
    expect(parseCsvObjects('')).toEqual([]);
  });
  it('出力: BOM・CRLF・引用符・式インジェクション対策、パースと往復一致', () => {
    const out = stringifyCsv([['a', 'b,c', 'd"e', 'f\ng'], ['=1+1', '+x', -5, '@y']]);
    expect(out.startsWith('﻿')).toBe(true);
    expect(out).toContain('a,"b,c","d""e","f\ng"\r\n');
    expect(out).toContain("'=1+1,'+x,-5,'@y");
    expect(stringifyCsv([['x']], { bom: false, eol: '\n' })).toBe('x\n');
    const rows = [['name', 'note'], ['山田, 太郎', '"quoted"'], ['', ' 前後に空白 '], ['multi\nline', '日本語']];
    expect(parseCsv(stringifyCsv(rows, { guardFormulas: false }))).toEqual(rows);
    expect(stringifyCsv([], { bom: false })).toBe('');
  });
  it('Shift_JIS のデコード', () => {
    expect(decodeShiftJis(Uint8Array.from([0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea]))).toBe('日本語');
    expect([...encodeShiftJis('日本語')]).toEqual([0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea]);
    expect(decodeShiftJis(encodeShiftJis('社員番号,氏名\r\n001,ｱｲｳ 髙橋〜太郎−1\r\n'))).toBe('社員番号,氏名\r\n001,ｱｲｳ 髙橋～太郎－1\r\n'); // 往復。〜 と − は Windows の字形に寄せる
    expect(() => encodeShiftJis('😀')).toThrow(RangeError);
    expect([...encodeShiftJis('a😀b', { onUnmappable: 'replace' })]).toEqual([0x61, 0x3f, 0x62]);
  });
});
