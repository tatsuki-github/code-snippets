import { describe, expect, it } from 'vitest';
import { byteLength, decodeSjisSingleByte, encodeSjisSingleByte, FixedWidthError, formatRecord, parseFile, parseRecord, recordWidth, type Layout } from './fixedWidth';

const layout: Layout = [
  { name: 'kind', width: 1, value: '1' },
  { name: 'code', width: 4, type: 'number' },
  { name: 'name', width: 8 },
  { name: 'memo', width: 4, align: 'right' },
];

describe('byteLength', () => {
  it('ASCII と半角カナは 1 バイト、全角は 2 バイト', () => {
    expect(byteLength('Aｱｶﾞ')).toBe(4);
    expect(byteLength('山田　')).toBe(6);
    expect(byteLength('𠮷')).toBe(2);
  });
});

describe('formatRecord / parseRecord', () => {
  it('左詰め・右詰め・0 埋めで書き、読むと元に戻る', () => {
    const line = formatRecord({ code: 7, name: '山田ｱ', memo: 'x' }, layout);
    expect(line).toBe('10007山田ｱ      x'); // name の空白 3 + memo の右詰めの空白 3
    expect(byteLength(line)).toBe(recordWidth(layout));
    expect(parseRecord(line, layout)).toEqual({ kind: '1', code: 7, name: '山田ｱ', memo: 'x' });
  });
  it('幅を超える値・負数・改行はエラー、truncate なら全角の途中で切らずに詰める', () => {
    expect(() => formatRecord({ code: 12345 }, layout)).toThrow(/桁数が多すぎます/);
    expect(() => formatRecord({ code: -1 }, layout)).toThrow(/0 以上の整数/);
    expect(() => formatRecord({ name: '山田太郎さん' }, layout)).toThrow(/長すぎます（name: 12 バイト > 8 バイト）/);
    expect(() => formatRecord({ name: 'a\nb' }, layout)).toThrow(/改行/);
    const t: Layout = [{ name: 'n', width: 5, truncate: true }];
    expect(formatRecord({ n: '山田太郎' }, t)).toBe('山田 ');
  });
  it('長さの違うレコード・全角が境目をまたぐ位置・数字でない数値項目はエラー（行番号つき）', () => {
    expect(() => parseRecord('1', layout, { lineNo: 3 })).toThrow(FixedWidthError);
    try {
      parseRecord('1000山田太郎さ x', [{ name: 'a', width: 4 }, { name: 'b', width: 9 }, { name: 'c', width: 4 }], { strictLength: false, lineNo: 9 });
    } catch (e) {
      expect(e).toMatchObject({ field: 'b', line: 9 });
    }
    expect(() => parseRecord('1abcd        ', layout, { strictLength: false })).toThrow(/数字ではありません/);
    expect(parseRecord('1    ' + ' '.repeat(12), layout).code).toBe(0);
    expect(parseRecord('1234567890123456789', [{ name: 'acct', width: 19, type: 'number' }]).acct).toBe('1234567890123456789');
  });
});

describe('parseFile', () => {
  it('先頭の区分でレイアウトを選び、末尾の空行と EOF 文字は読み飛ばす', () => {
    const head: Layout = [{ name: 'k', width: 1 }, { name: 'd', width: 4 }];
    const data: Layout = [{ name: 'k', width: 1 }, { name: 'v', width: 4, type: 'number' }];
    const rows = parseFile('1ABCD\r\n20012\r\n20003\r\n\u001a', (l) => (l[0] === '1' ? head : l[0] === '2' ? data : null));
    expect(rows.map((r) => r.record)).toEqual([{ k: '1', d: 'ABCD' }, { k: '2', v: 12 }, { k: '2', v: 3 }]);
    expect(() => parseFile('9xxxx', () => null)).toThrow(/レコードの種類が分かりません/);
  });
});

describe('1 バイト文字の Shift_JIS', () => {
  it('ASCII と半角カナを往復でき、全角はエラー', () => {
    const b = encodeSjisSingleByte('AB ｱｲｳﾞﾟ');
    expect([...b]).toEqual([0x41, 0x42, 0x20, 0xb1, 0xb2, 0xb3, 0xde, 0xdf]);
    expect(decodeSjisSingleByte(b)).toBe('AB ｱｲｳﾞﾟ');
    expect(new TextDecoder('shift_jis').decode(b)).toBe('AB ｱｲｳﾞﾟ'); // 標準のデコーダーとも一致
    expect(() => encodeSjisSingleByte('ア')).toThrow(FixedWidthError);
    expect(() => decodeSjisSingleByte(Uint8Array.of(0x82, 0xa0))).toThrow(FixedWidthError);
  });
});
