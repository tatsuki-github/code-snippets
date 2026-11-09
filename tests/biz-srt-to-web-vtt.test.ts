import { describe, expect, it } from 'vitest';
import { convertSrtToWebVtt } from '../scripts/catalog/biz-library/srtToWebVtt';

describe('convertSrtToWebVtt', () => {
  it('開始順に並べ、重なり・本文の改行・日本語とヘブライ語を保持する', () => {
    const srt = '\uFEFF2\r\n00:00:02,100 --> 00:00:03,000\r\n日本語 & <b>שלום</b> -->\r\n2行目\r\n \t\r\n1\r\n00:00:01,000 --> 00:00:02,500\r\n字幕';
    expect(convertSrtToWebVtt(srt, 250)).toEqual({
      vtt: 'WEBVTT\n\n1\n00:00:01.250 --> 00:00:02.750\n字幕\n\n2\n00:00:02.350 --> 00:00:03.250\n日本語 &amp; &lt;b&gt;שלום&lt;/b&gt; --&gt;\n2行目\n',
      cueCount: 2,
      dropped: 0,
      clipped: 0,
    });
  });

  it('前倒しで 0 ms 以前に終わる字幕を除外し、0 ms をまたぐ字幕を切り詰める', () => {
    const srt = '1\r00:00:00,000 --> 00:00:00,500\r除外\r\r2\r00:00:00,250 --> 00:00:00,750\r切り詰め\r\r3\r00:00:00,500 --> 00:00:01,000\r保持';
    expect(convertSrtToWebVtt(srt, -500)).toEqual({
      vtt: 'WEBVTT\n\n2\n00:00:00.000 --> 00:00:00.250\n切り詰め\n\n3\n00:00:00.000 --> 00:00:00.500\n保持\n',
      cueCount: 2,
      dropped: 1,
      clipped: 1,
    });
    expect(convertSrtToWebVtt(srt, -1000)).toEqual({
      vtt: 'WEBVTT\n\n', cueCount: 0, dropped: 3, clipped: 0,
    });
  });

  it('時・分・秒の繰り上がりをミリ秒精度で扱う', () => {
    const srt = '1\n99:59:59,999 --> 100:00:00,000\n字幕';
    expect(convertSrtToWebVtt(srt, 1).vtt).toContain('100:00:00.000 --> 100:00:00.001');
  });

  it.each([
    ['', /字幕がありません/],
    ['X\n00:00:01,000 --> 00:00:02,000\n本文', /行 1/],
    ['1\n00:60:01,000 --> 00:00:02,000\n本文', /行 2/],
    ['1\n00:00:02,000 --> 00:00:02,000\n本文', /行 2/],
    ['1\n00:00:02,001 --> 00:00:02,000\n本文', /行 2/],
    ['1\n00:00:01,000 --> 00:00:02,000\n', /行 3/],
    ['1\n00:00:01,000 --> 00:00:02,000\n本文\0', /行 3/],
    ['1\n00:00:01,000 --> 00:00:02,000\n本文\n2\n00:00:02,000 --> 00:00:03,000\n本文', /行 4/],
    ['1\n00:00:01,000 --> 00:00:02,000\n本文\n\n1\n00:00:02,000 --> 00:00:03,000\n本文', /行 5/],
  ])('不正な字幕を行番号つきで拒否する %#', (srt, error) => {
    expect(() => convertSrtToWebVtt(srt)).toThrow(error);
  });

  it('安全な整数で扱えない時刻調整を拒否する', () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,000\n字幕';
    expect(() => convertSrtToWebVtt(srt, 0.5)).toThrow(RangeError);
    expect(() => convertSrtToWebVtt(srt, Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
  });
});
