import { describe, expect, it } from 'vitest';
import { add, allocate, divideRound, formatMoney, money, multiply, parseMoney, subtract } from '../scripts/catalog/biz-library/money';
import { summarizeInvoice, taxInInclusive, taxOnExclusive } from '../scripts/catalog/biz-library/jpTax';
import { isValidCorporateNumber, parseInvoiceNumber } from '../scripts/catalog/biz-library/invoiceNumber';
import { addBusinessDays, endOfMonth, getHoliday, isBusinessDay, listHolidays } from '../scripts/catalog/biz-library/jpHolidays';
import { fromWareki, toWareki } from '../scripts/catalog/biz-library/wareki';
import { halfKanaToFull, hiraganaToKatakana, isKatakana, katakanaToHiragana, normalizeForSearch, toFullWidthAscii, toHalfWidthAscii } from '../scripts/catalog/biz-library/kana';
import { formatPostalCode, isValidPostalCode, lookupAddress, normalizePostalCode } from '../scripts/catalog/biz-library/postalCode';
import { isMobilePhone, isValidPhone, normalizePhone, parsePhone, toE164 } from '../scripts/catalog/biz-library/jpPhone';
import { decodeShiftJis, encodeShiftJis, parseCsv, parseCsvObjects, stringifyCsv } from '../scripts/catalog/biz-library/csv';

describe('money', () => {
  it('整数の最小単位で計算し、浮動小数の誤差が出ない', () => {
    expect(parseMoney('19.99', 'USD').amount).toBe(1999);
    expect(parseMoney('0.1', 'USD').amount + parseMoney('0.2', 'USD').amount).toBe(30);
    expect(parseMoney('1,234,567', 'JPY').amount).toBe(1234567);
    expect(parseMoney('-5.50', 'USD').amount).toBe(-550);
    expect(() => parseMoney('1.5', 'JPY')).toThrow(/decimal places/);
    expect(() => parseMoney('1,23', 'JPY')).toThrow();
    expect(() => parseMoney('abc', 'JPY')).toThrow();
    expect(() => money(1.5, 'JPY')).toThrow();
    expect(() => money(1, 'XXX')).toThrow(/unsupported/);
  });
  it('通貨が違う加減算は拒否する', () => {
    expect(add(money(100, 'JPY'), money(50, 'JPY')).amount).toBe(150);
    expect(subtract(money(100, 'JPY'), money(150, 'JPY')).amount).toBe(-50);
    expect(() => add(money(1, 'JPY'), money(1, 'USD'))).toThrow(/mismatch/);
  });
  it('divideRound: 各丸めモードと負数', () => {
    expect(divideRound(5, 2, 'round')).toBe(3);
    expect(divideRound(-5, 2, 'round')).toBe(-3);
    expect(divideRound(7, 3, 'floor')).toBe(2);
    expect(divideRound(-7, 3, 'floor')).toBe(-3);
    expect(divideRound(7, 3, 'ceil')).toBe(3);
    expect(divideRound(-7, 3, 'ceil')).toBe(-2);
    expect(divideRound(-7, 3, 'trunc')).toBe(-2);
    expect(divideRound(6, 3, 'floor')).toBe(2);
    expect(divideRound(1, -2, 'round')).toBe(-1);
    expect(() => divideRound(1, 0)).toThrow();
    expect(multiply(money(1980, 'JPY'), 3).amount).toBe(5940);
  });
  it('allocate: 合計が必ず一致し、比率に比例する', () => {
    expect(allocate(money(10000, 'JPY'), [1, 1, 1]).map((m) => m.amount)).toEqual([3334, 3333, 3333]);
    expect(allocate(money(100, 'JPY'), [70, 30]).map((m) => m.amount)).toEqual([70, 30]);
    expect(allocate(money(-10, 'JPY'), [1, 1, 1]).map((m) => m.amount)).toEqual([-4, -3, -3]);
    expect(allocate(money(5, 'JPY'), [0, 1]).map((m) => m.amount)).toEqual([0, 5]);
    for (let total = 0; total < 200; total += 7) for (const r of [[1, 2, 3], [5, 5], [1, 1, 1, 1, 1, 1, 1], [97, 3]]) expect(allocate(money(total, 'JPY'), r).reduce((a, m) => a + m.amount, 0)).toBe(total);
    expect(() => allocate(money(1, 'JPY'), [0, 0])).toThrow();
    expect(() => allocate(money(1, 'JPY'), [])).toThrow();
  });
  it('formatMoney', () => {
    expect(formatMoney(money(1234567, 'JPY'), 'en-US')).toBe('¥1,234,567');
    expect(formatMoney(money(1999, 'USD'), 'en-US')).toBe('$19.99');
  });
});

describe('jpTax', () => {
  it('税抜/税込の端数処理', () => {
    expect(taxOnExclusive(1980, 10)).toBe(198);
    expect(taxOnExclusive(1999, 10, 'floor')).toBe(199);
    expect(taxOnExclusive(1999, 10, 'ceil')).toBe(200);
    expect(taxOnExclusive(1995, 10, 'round')).toBe(200);
    expect(taxOnExclusive(100, 8)).toBe(8);
    expect(taxInInclusive(1100, 10)).toBe(100);
    expect(taxInInclusive(108, 8)).toBe(8);
    expect(taxInInclusive(1000, 10, 'floor')).toBe(90);
  });
  it('インボイス: 税率ごとに 1 回だけ端数処理する（行ごとに丸めた合計とは異なる）', () => {
    const s = summarizeInvoice([{ amount: 1980, rate: 10 }, { amount: 3333, rate: 10 }, { amount: 1200, rate: 8 }]);
    expect(s.byRate).toEqual([{ rate: 10, subtotal: 5313, tax: 531, total: 5844 }, { rate: 8, subtotal: 1200, tax: 96, total: 1296 }]);
    expect(s).toMatchObject({ subtotal: 6513, tax: 627, total: 7140 });
    const perLine = [1999, 1999, 1999].map((a) => taxOnExclusive(a, 10)).reduce((a, b) => a + b, 0);
    expect(perLine).toBe(597);
    expect(summarizeInvoice([1999, 1999, 1999].map((amount) => ({ amount, rate: 10 as const }))).tax).toBe(599);
  });
  it('税込入力・値引き(負数)・非課税・不正入力', () => {
    expect(summarizeInvoice([{ amount: 1100, rate: 10 }], { priceMode: 'inclusive' }).byRate[0]).toEqual({ rate: 10, subtotal: 1000, tax: 100, total: 1100 });
    expect(summarizeInvoice([{ amount: 1000, rate: 10 }, { amount: -300, rate: 10 }]).tax).toBe(70);
    expect(summarizeInvoice([{ amount: 500, rate: 0 }]).total).toBe(500);
    expect(summarizeInvoice([]).total).toBe(0);
    expect(() => summarizeInvoice([{ amount: 1.5, rate: 10 }])).toThrow();
    expect(() => summarizeInvoice([{ amount: 1, rate: 5.5 }])).toThrow();
  });
});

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

describe('jpHolidays', () => {
  const names = (y: number) => Object.fromEntries(listHolidays(y).map((h) => [h.date, h.name]));
  it('2024 年の祝日（振替休日を含む）が公式と一致する', () => {
    expect(Object.keys(names(2024))).toEqual(['2024-01-01', '2024-01-08', '2024-02-11', '2024-02-12', '2024-02-23', '2024-03-20', '2024-04-29', '2024-05-03', '2024-05-04', '2024-05-05', '2024-05-06', '2024-07-15', '2024-08-11', '2024-08-12', '2024-09-16', '2024-09-22', '2024-09-23', '2024-10-14', '2024-11-03', '2024-11-04', '2024-11-23']);
  });
  it('2025 年', () => {
    expect(Object.keys(names(2025))).toEqual(['2025-01-01', '2025-01-13', '2025-02-11', '2025-02-23', '2025-02-24', '2025-03-20', '2025-04-29', '2025-05-03', '2025-05-04', '2025-05-05', '2025-05-06', '2025-07-21', '2025-08-11', '2025-09-15', '2025-09-23', '2025-10-13', '2025-11-03', '2025-11-23', '2025-11-24']);
  });
  it('2026 年（国民の休日 9/22・振替休日 5/6）', () => {
    expect(Object.keys(names(2026))).toEqual(['2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20', '2026-04-29', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06', '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23', '2026-10-12', '2026-11-03', '2026-11-23']);
    expect(getHoliday('2026-09-22')).toBe('国民の休日');
    expect(getHoliday('2026-05-06')).toBe('振替休日');
  });
  it('特例年: 2019 の改元連休と 2020/2021 のオリンピック移動', () => {
    expect(Object.keys(names(2019)).filter((d) => d >= '2019-04-27' && d <= '2019-05-06')).toEqual(['2019-04-29', '2019-04-30', '2019-05-01', '2019-05-02', '2019-05-03', '2019-05-04', '2019-05-05', '2019-05-06']);
    expect(getHoliday('2020-07-23')).toBe('海の日');
    expect(getHoliday('2020-07-24')).toBe('スポーツの日');
    expect(getHoliday('2020-08-10')).toBe('山の日');
    expect(getHoliday('2020-07-20')).toBeNull();
    expect(getHoliday('2021-08-09')).toBe('振替休日');
    expect(getHoliday('2018-12-23')).toBe('天皇誕生日');
    expect(getHoliday('2018-12-24')).toBe('振替休日');
    expect(getHoliday('2019-12-23')).toBeNull();
  });
  it('対象外の年や不正な日付は例外', () => {
    expect(() => getHoliday('2002-01-01')).toThrow(RangeError);
    expect(() => getHoliday('2100-01-01')).toThrow(RangeError);
    expect(() => getHoliday('2026-02-30')).toThrow(RangeError);
    expect(() => getHoliday('2026/05/01')).toThrow(RangeError);
  });
  it('営業日計算', () => {
    expect(isBusinessDay('2026-05-01')).toBe(true); // 金
    expect(isBusinessDay('2026-05-02')).toBe(false); // 土
    expect(isBusinessDay('2026-05-06')).toBe(false);
    expect(isBusinessDay('2026-12-30', { yearEnd: true })).toBe(false);
    expect(isBusinessDay('2026-12-30')).toBe(true);
    expect(isBusinessDay('2026-06-10', { extraHolidays: ['2026-06-10'] })).toBe(false);
    expect(addBusinessDays('2026-04-28', 3)).toBe('2026-05-07'); // 4/29,5/3-6 は休み: 4/28(火)→4/30,5/1,5/7
    expect(addBusinessDays('2026-05-07', -3)).toBe('2026-04-28');
    expect(addBusinessDays('2026-05-02', 0)).toBe('2026-05-07');
    expect(addBusinessDays('2026-05-01', 0)).toBe('2026-05-01');
    expect(endOfMonth(2026, 5)).toBe('2026-05-31');
    expect(endOfMonth(2026, 5, 'previous')).toBe('2026-05-29');
    expect(endOfMonth(2026, 5, 'next')).toBe('2026-06-01');
    expect(endOfMonth(2028, 2)).toBe('2028-02-29');
  });
  it('全期間で例外が出ず、日曜の祝日には必ず振替が存在する', () => {
    for (let y = 2003; y <= 2099; y++) {
      const h = listHolidays(y);
      expect(h.length).toBeGreaterThanOrEqual(15);
      expect(new Set(h.map((x) => x.date)).size).toBe(h.length);
    }
  });
});

describe('wareki', () => {
  it('西暦→和暦（元号の境目・元年）', () => {
    expect(toWareki('2019-05-01').text).toBe('令和元年5月1日');
    expect(toWareki('2019-04-30').text).toBe('平成31年4月30日');
    expect(toWareki('1989-01-08').text).toBe('平成元年1月8日');
    expect(toWareki('1989-01-07').text).toBe('昭和64年1月7日');
    expect(toWareki('1926-12-25').text).toBe('昭和元年12月25日');
    expect(toWareki('1912-07-29').text).toBe('明治45年7月29日');
    expect(toWareki('2026-05-01')).toMatchObject({ era: '令和', abbr: 'R', year: 8 });
    expect(() => toWareki('1872-12-31')).toThrow();
    expect(() => toWareki('2026-02-30')).toThrow();
    expect(() => toWareki('20260101')).toThrow();
  });
  it('和暦→西暦（表記ゆれ・全角・範囲外の拒否）', () => {
    expect(fromWareki('令和6年5月1日')).toBe('2024-05-01');
    expect(fromWareki('R6.5.1')).toBe('2024-05-01');
    expect(fromWareki('平成元年1月8日')).toBe('1989-01-08');
    expect(fromWareki('H1/1/8')).toBe('1989-01-08');
    expect(fromWareki('昭和６４年１月７日')).toBe('1989-01-07');
    expect(fromWareki('令和元年5月1日')).toBe('2019-05-01');
    expect(() => fromWareki('令和元年4月30日')).toThrow(/outside/);
    expect(() => fromWareki('平成31年5月1日')).toThrow(/outside/);
    expect(() => fromWareki('昭和64年1月8日')).toThrow(/outside/);
    expect(() => fromWareki('令和6年2月30日')).toThrow();
    expect(() => fromWareki('西暦2024年')).toThrow();
  });
  it('往復変換が一致する', () => {
    for (const d of ['1873-01-01', '1912-07-30', '1926-12-25', '1989-01-08', '2019-05-01', '2024-02-29', '2099-12-31']) expect(fromWareki(toWareki(d).text)).toBe(d);
  });
});

describe('kana', () => {
  it('全角/半角英数と空白', () => {
    expect(toHalfWidthAscii('ＡＢＣ１２３！　～')).toBe('ABC123! ~');
    expect(toFullWidthAscii('ABC123! ~')).toBe('ＡＢＣ１２３！　～');
    expect(toHalfWidthAscii('あいう')).toBe('あいう');
  });
  it('ひらがな⇔カタカナ', () => {
    expect(hiraganaToKatakana('やまだ たろう ゔ')).toBe('ヤマダ タロウ ヴ');
    expect(katakanaToHiragana('ヤマダ タロウ ー')).toBe('やまだ たろう ー');
  });
  it('半角カナ→全角（濁点・半濁点・小書き・長音）', () => {
    expect(halfKanaToFull('ﾔﾏﾀﾞ ﾀﾛｳ')).toBe('ヤマダ タロウ');
    expect(halfKanaToFull('ｶﾞｷﾞｸﾞｹﾞｺﾞ ﾊﾟﾋﾟﾌﾟﾍﾟﾎﾟ ｳﾞ')).toBe('ガギグゲゴ パピプペポ ヴ');
    expect(halfKanaToFull('ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜｦﾝｧｨｩｪｫｬｭｮｯｰ')).toBe('アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンァィゥェォャュョッー');
    expect(halfKanaToFull('ﾞ単独 ｱﾟ')).toBe('ﾞ単独 アﾟ'); // 結合できない濁点はそのまま
    expect(halfKanaToFull('abc漢字')).toBe('abc漢字');
  });
  it('検索用の正規化で表記ゆれが一致する', () => {
    expect(normalizeForSearch('ﾔﾏﾀﾞ　たろう')).toBe(normalizeForSearch('やまだタロウ'));
    expect(normalizeForSearch('ＡＢＣ')).toBe(normalizeForSearch('abc'));
  });
  it('フリガナ検証', () => {
    expect(isKatakana('ヤマダ タロウ')).toBe(true);
    expect(isKatakana('ヤマダtarou')).toBe(false);
    expect(isKatakana('やまだ')).toBe(false);
    expect(isKatakana('')).toBe(false);
  });
});

describe('postalCode / jpPhone', () => {
  it('郵便番号の正規化・検証・整形', () => {
    expect(normalizePostalCode('〒１００－０００１')).toBe('1000001');
    expect(isValidPostalCode('100-0001')).toBe(true);
    expect(isValidPostalCode('100-001')).toBe(false);
    expect(formatPostalCode('1000001')).toBe('100-0001');
    expect(() => formatPostalCode('123')).toThrow();
  });
  const fakeFetch = (body: unknown, ok = true, status = 200) => async () => ({ ok, status, json: async () => body });
  it('住所検索: 成功・該当なし・API エラー・HTTP エラー・不正入力', async () => {
    const hit = await lookupAddress('100-0001', { fetchImpl: fakeFetch({ status: 200, message: null, results: [{ zipcode: '1000001', address1: '東京都', address2: '千代田区', address3: '千代田', kana1: 'ﾄｳｷｮｳﾄ', kana2: 'ﾁﾖﾀﾞｸ', kana3: 'ﾁﾖﾀﾞ' }] }) });
    expect(hit).toEqual([{ postalCode: '100-0001', prefecture: '東京都', city: '千代田区', town: '千代田', prefectureKana: 'ﾄｳｷｮｳﾄ', cityKana: 'ﾁﾖﾀﾞｸ', townKana: 'ﾁﾖﾀﾞ' }]);
    expect(await lookupAddress('0000000', { fetchImpl: fakeFetch({ status: 200, message: null, results: null }) })).toEqual([]);
    await expect(lookupAddress('1000001', { fetchImpl: fakeFetch({ status: 400, message: 'bad' }) })).rejects.toThrow(/bad/);
    await expect(lookupAddress('1000001', { fetchImpl: fakeFetch({}, false, 503) })).rejects.toThrow(/503/);
    await expect(lookupAddress('12', { fetchImpl: fakeFetch({}) })).rejects.toThrow(RangeError);
  });
  it('API が応答しない場合はタイムアウトで中断される', async () => {
    const hang = (_u: string, init?: { signal?: AbortSignal }) => new Promise<never>((_r, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))));
    await expect(lookupAddress('1000001', { fetchImpl: hang as never, timeoutMs: 20 })).rejects.toThrow('aborted');
  });
  it('電話番号: 種別と整形', () => {
    expect(parsePhone('０９０（１２３４）５６７８')).toEqual({ digits: '09012345678', kind: 'mobile', formatted: '090-1234-5678' });
    expect(parsePhone('+81 90-1234-5678')?.digits).toBe('09012345678');
    expect(parsePhone('03-1234-5678')).toMatchObject({ kind: 'landline', formatted: '03-1234-5678' });
    expect(parsePhone('06-1234-5678')?.formatted).toBe('06-1234-5678');
    expect(parsePhone('0120-123-456')).toMatchObject({ kind: 'toll_free', formatted: '0120-123-456' });
    expect(parsePhone('0800-123-4567')).toMatchObject({ kind: 'toll_free', formatted: '0800-123-4567' });
    expect(parsePhone('050-1234-5678')?.kind).toBe('ip');
    expect(parsePhone('0570-123-456')?.kind).toBe('navi_dial');
    expect(parsePhone('0463-12-3456')).toMatchObject({ kind: 'landline', formatted: null });
    expect(parsePhone('12345')).toBeNull();
    expect(parsePhone('abc')).toBeNull();
    expect(isMobilePhone('080-1111-2222')).toBe(true);
    expect(isMobilePhone('03-1111-2222')).toBe(false);
    expect(toE164('090-1234-5678')).toBe('+819012345678');
    expect(toE164('xx')).toBeNull();
    expect(normalizePhone('(03) 1234.5678')).toBe('0312345678');
  });
  it('isValidPhone: 桁数だけ合う番号(kind が unknown)を弾く。全角・ハイフン・+81 は正規化して判定', () => {
    for (const ok of ['090-1234-5678', '０９０－１２３４－５６７８', '03-1234-5678', '+81 90 1234 5678', '0120-123-456', '0120123456', '0467-12-3456']) expect(isValidPhone(ok), ok).toBe(true);
    for (const ng of ['090-1234-567', '0901234567', '12345', '', '電話', '010-1234-56789', '0901234567890', '00-1234-5678']) expect(isValidPhone(ng), ng).toBe(false);
  });
});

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

describe('parseJpDate / decodeCsvBytes（実案件で見つかった不足）', () => {
  it('Excel・手入力の日付表記ゆれを ISO にそろえる', async () => {
    const { parseJpDate, fromWareki } = await import('../scripts/catalog/biz-library/wareki');
    const ok: [string, string][] = [['2024-05-01', '2024-05-01'], ['2024/5/1', '2024-05-01'], ['2024.5.1', '2024-05-01'], ['2024年5月1日', '2024-05-01'], ['20240501', '2024-05-01'], ['令和6年5月1日', '2024-05-01'], ['R6.5.1', '2024-05-01'], ['Ｒ６．５．１', '2024-05-01'], ['２０２４／５／１', '2024-05-01'], ['令和6年5月1日(水)', '2024-05-01'], ['令和6年5月1日（水）', '2024-05-01'], ['2024/5/1 水曜日', '2024-05-01'], ['平成31年4月30日', '2019-04-30'], ['令和元年5月1日', '2019-05-01']];
    for (const [i, o] of ok) expect(parseJpDate(i), i).toBe(o);
    for (const bad of ['', '5/1', '24/5/1', '2024-02-30', '令和6年13月1日', '2024年5月', 'あした', '20241301']) expect(() => parseJpDate(bad), bad).toThrow(RangeError);
    expect(fromWareki('Ｒ３．４．１')).toBe('2021-04-01'); // 全角の元号・記号も読める
  });
  it('CSV の文字コードを判定する（UTF-8 BOM / BOM なし / Shift_JIS / UTF-16）', async () => {
    const { decodeCsvBytes, encodeShiftJis } = await import('../scripts/catalog/biz-library/csv');
    const text = '氏名,番号\r\n山田 太郎,0012\r\n';
    expect(decodeCsvBytes(new TextEncoder().encode('\uFEFF' + text))).toEqual({ text, encoding: 'utf-8' });
    expect(decodeCsvBytes(new TextEncoder().encode(text))).toEqual({ text, encoding: 'utf-8' });
    expect(decodeCsvBytes(encodeShiftJis(text))).toEqual({ text, encoding: 'shift_jis' });
    expect(decodeCsvBytes(new TextEncoder().encode('a,b\n1,2\n')).encoding).toBe('utf-8');
    const u16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
    expect(decodeCsvBytes(u16)).toEqual({ text, encoding: 'utf-16le' });
    expect(decodeCsvBytes(new Uint8Array(0)).text).toBe('');
  });
});

import { parseJpAmount } from '../scripts/catalog/biz-library/money';
import { foldSmallKana, normalizeCompanyName, normalizePayerName } from '../scripts/catalog/biz-library/kana';
describe('parseJpAmount（帳票・Excel の円表記）', () => {
  it.each([['1,000円', 1000], ['¥1,000', 1000], ['￥１，０００', 1000], ['△500', -500], ['▲1,500円', -1500], ['(2,000)', -2000], ['-30', -30], ['0', 0], [' 12 ', 12], ['１２３４５６７８', 12345678]])('%s → %s', (t, n) => { expect(parseJpAmount(t)).toBe(n); });
  it.each(['', '1.5', '1億円', '3万円', '12,34', '1,000.00', 'abc', '1,0000', '--5', '△', '()', '99999999999999999999', '1 000 円x'])('%j は例外（黙って 0 や概算にしない）', (t) => { expect(() => parseJpAmount(t)).toThrow(RangeError); });
});
describe('normalizeCompanyName（会社名の名寄せキー）', () => {
  it.each([['(株)第一銀行', '株式会社第一銀行'], ['㈱第一銀行', '第一銀行'], ['第一銀行株式会社', '株式会社 第一銀行'], ['株式会社　ＡＢＣ・商事', 'abc商事'], ['ｱｲｳ商事（有）', 'アイウ商事'], ['あいう商事', 'アイウ商事'], ['医療法人 さくら会', 'サクラ会']])('%s と %s は同じキー', (a, b) => { expect(normalizeCompanyName(a)).toBe(normalizeCompanyName(b)); });
  it('別の会社は別のキー。法人格だけの文字列は空', () => {
    expect(normalizeCompanyName('第一銀行')).not.toBe(normalizeCompanyName('第二銀行'));
    expect(normalizeCompanyName('株式会社')).toBe('');
  });
});

describe('normalizePayerName（銀行の振込人名義）', () => {
  it('法人格の略記・半角カナ・小書き文字の違いを吸収して同じキーになる', () => {
    const key = normalizePayerName('ヤマダショウテン');
    for (const bank of ['ｶ)ﾔﾏﾀﾞｼﾖｳﾃﾝ', 'ﾔﾏﾀﾞｼﾖｳﾃﾝ(ｶ', 'ﾕ)ﾔﾏﾀﾞｼﾖｳﾃﾝ', 'ヤマダ　ショウテン', 'やまだしょうてん', 'ﾔﾏﾀﾞ ｼﾖｳﾃﾝ', 'ｶ)ヤマダシヨウテン']) expect(normalizePayerName(bank), bank).toBe(key);
  });
  it('長音・濁点・別の名前は区別する', () => {
    expect(normalizePayerName('ﾋﾞｰﾙｺｳﾎﾞｳ')).toBe(normalizePayerName('ビールコウボウ'));
    expect(normalizePayerName('ビールコウボウ')).not.toBe(normalizePayerName('ヒルコウボウ'));
    expect(normalizePayerName('ﾔﾏﾀﾞ')).not.toBe(normalizePayerName('ヤマタ'));
    expect(normalizePayerName('ｶ)ﾔﾏﾀﾞ')).not.toBe(normalizePayerName('ﾔﾏﾀﾞｶ'));
    expect(normalizePayerName('')).toBe('');
  });
  it('foldSmallKana', () => {
    expect(foldSmallKana('ショウテン ッ ァィゥェォ ヶ')).toBe('シヨウテン ツ アイウエオ ケ');
    expect(foldSmallKana('abc あいう')).toBe('abc あいう');
  });
});

describe('isBusinessDay を filter / map に直接渡しても壊れない', () => {
  it('第 2 引数に添字(数)が入っても、オプションなしと同じ結果', async () => {
    const { isBusinessDay } = await import('../scripts/catalog/biz-library/jpHolidays');
    const days = ['2026-11-02', '2026-11-03', '2026-11-07', '2026-11-09'];
    // @ts-expect-error filter のコールバックに直接渡すと型は合わないが、実行時は安全に動く
    expect(days.filter(isBusinessDay)).toEqual(['2026-11-02', '2026-11-09']);
    expect(days.filter((d) => isBusinessDay(d))).toEqual(['2026-11-02', '2026-11-09']);
  });
});
