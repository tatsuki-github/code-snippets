import { describe, expect, it } from 'vitest';
import { buildRedactionFilter } from './redactionFilter';

const frame = { width: 1920, height: 1080 };
const mask = (over = {}) => ({ x: 10, y: 20, width: 100, height: 50, startMs: 1000, endMs: 2500, ...over });

describe('redactionFilter', () => {
  it('時刻つきの黒塗りを FFmpeg の drawbox に変換する（先頭で時刻を 0 に揃える）', () => {
    expect(buildRedactionFilter(frame, [mask()])).toBe("setpts=PTS-STARTPTS,drawbox=x=10:y=20:w=100:h=50:color=black:t=fill:enable='gte(t,1.000)*lt(t,2.500)'");
  });
  it('複数のマスクはカンマで連結する。ミリ秒は秒に直して小数 3 桁', () => {
    const f = buildRedactionFilter(frame, [mask(), mask({ x: 0, startMs: 1, endMs: 1234 })]);
    expect(f.split(',drawbox=')).toHaveLength(3);
    expect(f).toContain("gte(t,0.001)*lt(t,1.234)");
  });
  it('フレームの端ちょうどまでは許し、はみ出しは拒否する', () => {
    expect(() => buildRedactionFilter(frame, [mask({ x: 1820, width: 100 })])).not.toThrow();
    expect(() => buildRedactionFilter(frame, [mask({ x: 1821, width: 100 })])).toThrow(RangeError);
    expect(() => buildRedactionFilter(frame, [mask({ y: 1040, height: 41 })])).toThrow(RangeError);
  });
  it('幅・高さが 0 や小数、負の座標、終了が開始以前の時刻は拒否する', () => {
    expect(() => buildRedactionFilter(frame, [mask({ width: 0 })])).toThrow(RangeError);
    expect(() => buildRedactionFilter(frame, [mask({ x: 1.5 })])).toThrow(RangeError);
    expect(() => buildRedactionFilter(frame, [mask({ x: -1 })])).toThrow(RangeError);
    expect(() => buildRedactionFilter(frame, [mask({ startMs: 2000, endMs: 2000 })])).toThrow(RangeError);
    expect(() => buildRedactionFilter(frame, [mask({ endMs: 2_147_483_648 })])).toThrow(RangeError);
  });
  it('マスクが 0 件・フレームサイズの誤りは拒否する（黒塗り無しで出力させない）', () => {
    expect(() => buildRedactionFilter(frame, [])).toThrow(TypeError);
    expect(() => buildRedactionFilter({ width: 0, height: 10 }, [mask()])).toThrow(TypeError);
  });
});
