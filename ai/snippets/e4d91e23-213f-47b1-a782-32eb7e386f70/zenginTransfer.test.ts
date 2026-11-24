import { describe, expect, it } from 'vitest';
import { byteLength, recordWidth } from './fixedWidth';
import { buildZenginFile, DATA, END, HEADER, parseZenginFile, toZenginKana, TRAILER } from './zenginTransfer';

const header = { requesterCode: '123', requesterName: 'ｶ)ﾃｽﾄ', transferDate: '0401', bankCode: '1', bankName: 'ﾃｽﾄｷﾞﾝｺｳ', branchCode: '1', branchName: 'ﾎﾝﾃﾝ', accountType: 1 as const, accountNumber: '1234567' };
const t = (amount: number, payeeName = 'ﾔﾏﾀﾞ ﾀﾛｳ') => ({ bankCode: '9', bankName: 'ｱｲｳ', branchCode: '12', branchName: 'ｴｵ', accountType: 1 as const, accountNumber: '7', payeeName, amount });

describe('レイアウト', () => {
  it('どのレコードも 120 バイト（全銀協の規定）', () => {
    for (const l of [HEADER, DATA, TRAILER, END]) expect(recordWidth(l)).toBe(120);
  });
});

describe('toZenginKana', () => {
  it('全角カナ・ひらがな・濁点・半濁点・小さいカナ・長音・全角英数を半角にそろえる', () => {
    expect(toZenginKana('ヤマダ　タロウ')).toBe('ﾔﾏﾀﾞ ﾀﾛｳ');
    expect(toZenginKana('がっこう パーク')).toBe('ｶﾞﾂｺｳ ﾊﾟ-ｸ');
    expect(toZenginKana('ヴィクトリア')).toBe('ｳﾞｲｸﾄﾘｱ');
    expect(toZenginKana('ｶﾞｯｺｳ')).toBe('ｶﾞﾂｺｳ'); // 半角の入力もそのまま（小さいカナだけ直す）
    expect(toZenginKana('ＡＢＣ　ｓｈｏｐ（カ）')).toBe('ABC SHOP(ｶ)');
    expect(toZenginKana('ヰヱヲ')).toBe('ｲｴｦ');
    expect(() => toZenginKana('山田')).toThrow(/使えない文字があります: 山田/);
    expect(() => toZenginKana('A&B')).toThrow(/&/);
  });
  it('全角カタカナ 86 字すべてを、使える半角カナに直せる', () => {
    for (let c = 0x30a1; c <= 0x30f4; c++) expect(() => toZenginKana(String.fromCharCode(c))).not.toThrow();
  });
});

describe('buildZenginFile / parseZenginFile', () => {
  it('ヘッダー・データ・トレーラー・エンドを作り、件数と合計を計算する', () => {
    const f = buildZenginFile(header, [t(1000), t(2500, 'スズキ ハナコ')]);
    const lines = f.text.split('\r\n').filter(Boolean);
    expect(lines.map((l) => l[0])).toEqual(['1', '2', '2', '8', '9']);
    for (const l of lines) expect(byteLength(l)).toBe(120);
    expect(lines[0]!.slice(0, 16)).toBe('12100000000123ｶ)'); // 区分 1・種別 21・コード区分 0・依頼人コード 10 桁
    expect(lines[1]!.slice(0, 8)).toBe('20009ｱｲｳ');
    expect(lines[3]!.slice(0, 19)).toBe('8000002000000003500');
    expect(f.bytes.length).toBe(5 * 122);
    expect(f).toMatchObject({ count: 2, total: 3500 });
    const p = parseZenginFile(f.text);
    expect(p.problems).toEqual([]);
    expect(p.data.map((d) => [d.payeeName, d.amount, d.accountNumber])).toEqual([['ﾔﾏﾀﾞ ﾀﾛｳ', 1000, 7], ['ｽｽﾞｷ ﾊﾅｺ', 2500, 7]]);
    expect(new TextDecoder('shift_jis').decode(f.bytes)).toBe(f.text);
  });
  it('金額・桁数・日付・名義の誤りは何件目かを付けてエラー', () => {
    expect(() => buildZenginFile(header, [t(0)])).toThrow(/1 件目: 金額は/);
    expect(() => buildZenginFile(header, [t(1), t(1.5)])).toThrow(/2 件目/);
    expect(() => buildZenginFile(header, [t(1, '山田')])).toThrow(/1 件目: 全銀で使えない文字/);
    expect(() => buildZenginFile(header, [t(1, 'ｱ'.repeat(31))])).toThrow(/長すぎます/);
    expect(() => buildZenginFile({ ...header, transferDate: '1301' }, [])).toThrow(/MMDD/);
    expect(() => buildZenginFile({ ...header, accountNumber: '12345678' }, [])).toThrow(/7 桁以内/);
    expect(buildZenginFile({ ...header, transferDate: new Date(2026, 2, 5) }, []).text.slice(54, 58)).toBe('0305'); // 1+2+1+10+40 バイト目の後ろ
  });
  it('件数・合計が合わないファイルを見つける', () => {
    const f = buildZenginFile(header, [t(1000), t(2000)]);
    const lines = f.text.split('\r\n');
    const broken = [lines[0], lines[1], lines[3], lines[4], ''].join('\r\n'); // データ 1 件を消す
    expect(parseZenginFile(broken).problems).toEqual(['件数が合いません（トレーラー 2 / データ 1）', '合計金額が合いません（トレーラー 3000 / データ 1000）']);
    expect(() => parseZenginFile(lines[1]!)).toThrow(/ヘッダーまたはトレーラー/);
  });
});
