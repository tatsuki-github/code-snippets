import { describe, expect, it } from 'vitest';
import { parseMetarSurfaceWind } from './metarWind';

describe('parseMetarSurfaceWind（METAR の地上風）', () => {
  it('風向・風速（ノット）。METAR の接頭辞は省ける', () => {
    expect(parseMetarSurfaceWind('METAR RJTT 291200Z 36010KT 9999 FEW020 15/08 Q1020')).toEqual({ station: 'RJTT', time: '291200Z', direction: 360, speed: 10, gust: null, unit: 'KT', range: null });
    expect(parseMetarSurfaceWind('KJFK 281651Z 28016KT 10SM').direction).toBe(280);
    expect(parseMetarSurfaceWind('SPECI EGLL 011020Z 09005KT').station).toBe('EGLL');
  });
  it('突風（G）・単位 MPS / KMH・3 桁の風速', () => {
    expect(parseMetarSurfaceWind('KJFK 281651Z 28016G25KT')).toMatchObject({ speed: 16, gust: 25 });
    expect(parseMetarSurfaceWind('UUEE 121030Z 18004MPS')).toMatchObject({ speed: 4, unit: 'MPS' });
    expect(parseMetarSurfaceWind('ZZZZ 121030Z 18015KMH').unit).toBe('KMH');
    expect(parseMetarSurfaceWind('KDEN 121030Z 270105G120KT')).toMatchObject({ direction: 270, speed: 105, gust: 120 }); // 風向 3 桁 + 風速 3 桁
  });
  it('風向が定まらない（VRB）は direction が null。静穏（00000KT）は風向 0・風速 0', () => {
    expect(parseMetarSurfaceWind('KORD 121030Z VRB03KT')).toMatchObject({ direction: null, speed: 3 });
    expect(parseMetarSurfaceWind('KORD 121030Z 00000KT')).toMatchObject({ direction: 0, speed: 0 });
  });
  it('風向の変化範囲（270V330）を range で返す。COR・AUTO の印を飛ばす', () => {
    expect(parseMetarSurfaceWind('KORD 121030Z 30010KT 270V330 10SM').range).toEqual([270, 330]);
    expect(parseMetarSurfaceWind('METAR COR KORD 121030Z AUTO 30010KT').speed).toBe(10);
    expect(parseMetarSurfaceWind('KORD 121030Z AUTO COR 30010KT').direction).toBe(300);
  });
  it('矛盾する値（風向 0 で風速あり・風速 0 で風向あり・突風が風速以下・風向 360 超）は SyntaxError', () => {
    for (const w of ['00010KT', '18000KT', '18010G10KT', '18010G05KT', '37010KT']) expect(() => parseMetarSurfaceWind(`KORD 121030Z ${w}`), w).toThrow(SyntaxError);
  });
  it('観測所・時刻・風の欠落や不正は SyntaxError。範囲の 0 や 361 も不正', () => {
    for (const r of ['', 'KORD', 'KORD 121030Z', 'KORD 121030Z 9999', 'KOR 121030Z 18010KT', 'KORD 321030Z 18010KT', 'KORD 122530Z 18010KT', 'KORD 121060Z 18010KT', 'KORD 121030Z 18010', 'kord 121030Z 18010KT'])
      expect(() => parseMetarSurfaceWind(r), r).toThrow(SyntaxError);
    expect(() => parseMetarSurfaceWind('KORD 121030Z 30010KT 000V330')).toThrow(SyntaxError);
    expect(() => parseMetarSurfaceWind('KORD 121030Z 30010KT 270V361')).toThrow(SyntaxError);
  });
});
