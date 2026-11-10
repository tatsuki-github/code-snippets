
import { describe, expect, it } from 'vitest';
import { isValidCorporateNumber, parseInvoiceNumber } from './invoiceNumber';

describe('invoiceNumber', () => {
  it('法人番号のチェックデジット（国税庁 7000012050002）', () => {
    expect(isValidCorporateNumber('7000012050002')).toBe(true);
    expect(isValidCorporateNumber('7000012050003')).toBe(false);
    expect(isValidCorporateNumber('700001205000')).toBe(false);
    expect(isValidCorporateNumber('abcdefghijklm')).toBe(false);
    expect(isValidCorporateNumber('７０００－０１２０－５０００２')).toBe(true);
  });
  it('登録番号 T+13桁の正規化', () => {
    expect(parseInvoiceNumber('Ｔ７０００－０１２０－５０００２')).toEqual({ valid: true, normalized: 'T7000012050002', digits: '7000012050002', kind: 'corporation' });
    expect(parseInvoiceNumber('t7000012050002')).toMatchObject({ valid: true });
    expect(parseInvoiceNumber('T1234')).toEqual({ valid: false, reason: 'format' });
    expect(parseInvoiceNumber('7000012050002')).toEqual({ valid: false, reason: 'format' });
    expect(parseInvoiceNumber('T1234567890123')).toMatchObject({ valid: true, kind: 'other' });
  });
});
