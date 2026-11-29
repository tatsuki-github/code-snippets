import { describe, expect, it } from 'vitest';
import { dropFrameIndex } from './smpteDropframe';

describe('dropFrameIndex（SMPTE ドロップフレーム・29.97 / 59.94fps）', () => {
  it('先頭は 0、1 秒は 30 フレーム、1 分手前は 1799', () => {
    expect(dropFrameIndex('00:00:00;00', 30)).toBe(0);
    expect(dropFrameIndex('00:00:01;00', 30)).toBe(30);
    expect(dropFrameIndex('00:00:59;29', 30)).toBe(1799);
  });
  it('1 分ちょうど（10 の倍数でない分）は、先頭の 2 フレームを飛ばして 00:01:00;02 が 1800 番', () => {
    expect(dropFrameIndex('00:01:00;02', 30)).toBe(1800);
    expect(dropFrameIndex('00:01:00;29', 30)).toBe(1827);
    expect(dropFrameIndex('00:02:00;02', 30)).toBe(3598); // 2 分目も 2 フレーム飛ばす
  });
  it('10 分ちょうどは飛ばさない: 00:10:00;00 は 17982 番（10 分 = 17982 フレーム）', () => {
    expect(dropFrameIndex('00:10:00;00', 30)).toBe(17982);
    expect(dropFrameIndex('00:09:59;29', 30)).toBe(17981);
    expect(dropFrameIndex('01:00:00;00', 30)).toBe(107892); // 1 時間 = 107,892 フレーム
  });
  it('59.94fps は 4 フレームずつ飛ばす: 00:01:00;04 が 3600 番', () => {
    expect(dropFrameIndex('00:01:00;04', 60)).toBe(3600);
    expect(dropFrameIndex('00:10:00;00', 60)).toBe(35964);
  });
  it('飛ばされた（存在しない）ラベル・範囲外・形式の誤りは SyntaxError。10 分の倍数の分は 00 も有効', () => {
    expect(() => dropFrameIndex('00:01:00;00', 30)).toThrow(SyntaxError);
    expect(() => dropFrameIndex('00:01:00;01', 30)).toThrow(SyntaxError);
    expect(() => dropFrameIndex('00:01:00;03', 60)).toThrow(SyntaxError);
    expect(() => dropFrameIndex('00:10:00;00', 30)).not.toThrow();
    for (const bad of ['00:00:00:00', '0:0:0;0', '24:00:00;00', '00:60:00;00', '00:00:60;00', '00:00:00;30', '']) expect(() => dropFrameIndex(bad, 30), bad).toThrow(SyntaxError);
    expect(() => dropFrameIndex('00:00:00;00', 25 as 30)).toThrow(SyntaxError);
  });
});
