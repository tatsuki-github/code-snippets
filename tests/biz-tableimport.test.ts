import { describe, expect, it } from 'vitest';
import { ascii, createRowIssues, dateCell, digitsCell, pick, readTable, TableImportError, text, yenCell } from '../scripts/catalog/biz-library/tableImport';
import { encodeShiftJis } from '../scripts/catalog/biz-library/csv';

describe('tableImport', () => {
  it('CSV: Shift_JIS・UTF-8(BOM)・UTF-16 を自動判定し、見出しをキーにした行にする', () => {
    const csv = '氏名,番号\r\n山田 太郎,0012\r\n';
    for (const b of [encodeShiftJis(csv), new TextEncoder().encode('﻿' + csv), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(csv, 'utf16le')])]) expect(readTable(new Uint8Array(b))).toEqual([{ 氏名: '山田 太郎', 番号: '0012' }]);
  });
  it('空・壊れた xlsx・列数の合わない CSV は TableImportError', () => {
    expect(() => readTable(new Uint8Array(0))).toThrow(expect.objectContaining({ code: 'empty_file' }));
    expect(() => readTable(new Uint8Array([0x50, 0x4b, 3, 4, 9, 9]))).toThrow(expect.objectContaining({ code: 'invalid_file' }));
    expect(() => readTable(new TextEncoder().encode('a,b\n1\n'))).toThrow(TableImportError);
  });
  it('pick: 見出しの全角半角・大文字小文字・空白・アンダースコアのゆれを吸収。別名のどれでもよい', () => {
    const row = { ' 受給者証 番号 ': 'x', Cert_No: 'y', 'ﾌﾘｶﾞﾅ': 'z' };
    expect(pick(row, ['受給者証番号'])).toBe('x');
    expect(pick(row, ['certno'])).toBe('y');
    expect(pick(row, ['フリガナ'])).toBe('z');
    expect(pick(row, ['なし'])).toBeNull();
  });
  it('text は表記を変えない（全角かっこ・㈱）、ascii は全角を半角に', () => {
    expect(text(' 山田（改姓） ')).toBe('山田（改姓）');
    expect(text('㈱テスト')).toBe('㈱テスト');
    expect(ascii(' ＡＢＣ１２３ ')).toBe('ABC123');
    expect(text(null)).toBe('');
    expect(text(12)).toBe('12');
  });
  it('digitsCell: 数値セルで落ちた先頭の 0 を補い padded を立てる。文字列セルは補わない', () => {
    expect(digitsCell(9876543, 10)).toEqual({ value: '0009876543', padded: true });
    expect(digitsCell('9876543', 10)).toEqual({ value: '9876543', padded: false });
    expect(digitsCell(' ０１２３-４５６７８９ ', 10)).toEqual({ value: '0123456789', padded: false });
    expect(digitsCell(1234567890, 10)).toEqual({ value: '1234567890', padded: false });
    expect(digitsCell(null, 10)).toEqual({ value: '', padded: false });
  });
  it('dateCell: 空は null、読めなければ undefined、和暦・西暦の表記ゆれは ISO', () => {
    expect(dateCell(null)).toBeNull();
    expect(dateCell('')).toBeNull();
    expect(dateCell('令和6年5月1日')).toBe('2024-05-01');
    expect(dateCell('２０２４／５／１')).toBe('2024-05-01');
    expect(dateCell('2024-05-01')).toBe('2024-05-01');
    expect(dateCell('あした')).toBeUndefined();
    expect(dateCell('2024-02-30')).toBeUndefined();
  });
  it('createRowIssues: 上限つきで返し、件数は全件', () => {
    const i = createRowIssues(2);
    for (let n = 2; n < 10; n++) i.error(n, 'x');
    i.warn(3, 'w');
    expect(i.hasErrors).toBe(true);
    expect(i.errorCount).toBe(8);
    expect(i.errors()).toHaveLength(2);
    expect(i.warnings()).toEqual([{ row: 3, message: 'w' }]);
    expect(createRowIssues().hasErrors).toBe(false);
  });
  it('yenCell: ¥・円・カンマ・全角・負数の表記を整数にし、空は null、小数・読めない値は undefined', () => {
    expect([yenCell('¥12,800'), yenCell('￥１２，８００'), yenCell('12800円'), yenCell(' 12 800 '), yenCell(12800), yenCell('0')]).toEqual([12800, 12800, 12800, 12800, 12800, 0]);
    expect([yenCell('△500'), yenCell('▲1,500'), yenCell('(500)'), yenCell('-500'), yenCell('−500')]).toEqual([-500, -1500, -500, -500, -500]);
    expect([yenCell(''), yenCell(null)]).toEqual([null, null]);
    expect([yenCell('12,800.5'), yenCell(12800.5), yenCell('abc'), yenCell('1,28,00'), yenCell('12,80'), yenCell('9'.repeat(20))]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });
});
