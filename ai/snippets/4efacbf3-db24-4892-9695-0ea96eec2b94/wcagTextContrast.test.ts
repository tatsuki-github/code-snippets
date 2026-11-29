import { describe, expect, it } from 'vitest';
import { checkTextContrast } from './wcagTextContrast';

const pair = (over = {}) => ({ id: 'p', foreground: '#000000', background: '#ffffff', sizePx: 16, ...over });

describe('wcagTextContrast', () => {
  it('黒と白は 21:1。前景と背景を入れ替えても同じ比', () => {
    expect(checkTextContrast(pair())).toMatchObject({ id: 'p', ratio: 21, minimum: 4.5, passes: true });
    expect(checkTextContrast(pair({ foreground: '#fff', background: '#000' })).ratio).toBeCloseTo(21);
  });
  it('AA の境界: #767676（4.54:1）は通り、#777777（4.48:1）は通常の文字では落ちる（丸めない）', () => {
    expect(checkTextContrast(pair({ foreground: '#767676' })).passes).toBe(true);
    const r = checkTextContrast(pair({ foreground: '#777777' }));
    expect(r.ratio).toBeCloseTo(4.48, 1);
    expect(r.passes).toBe(false);
  });
  it('大きな文字（24px 以上、または太字 18.67px 以上）は基準が 3:1 に下がる', () => {
    const gray = { foreground: '#777777' };
    expect(checkTextContrast(pair({ ...gray, sizePx: 24 }))).toMatchObject({ minimum: 3, passes: true });
    expect(checkTextContrast(pair({ ...gray, sizePx: 23.9 })).minimum).toBe(4.5);
    expect(checkTextContrast(pair({ ...gray, sizePx: 18.67, bold: true })).minimum).toBe(3);
    expect(checkTextContrast(pair({ ...gray, sizePx: 18.6, bold: true })).minimum).toBe(4.5);
  });
  it('半透明の文字色は背景に重ねて評価する（黒 50% on 白 ≒ 灰色 4:1）', () => {
    const r = checkTextContrast(pair({ foreground: '#00000080' }));
    expect(r.ratio).toBeGreaterThan(3.9);
    expect(r.ratio).toBeLessThan(4.1);
  });
  it('半透明の背景は、不透明な下地（canvas）が無ければ拒否する', () => {
    expect(() => checkTextContrast(pair({ background: '#ffffff80' }))).toThrow(TypeError);
    expect(checkTextContrast(pair({ background: '#ffffff80', canvas: '#ffffff' })).ratio).toBe(21);
    expect(() => checkTextContrast(pair({ canvas: '#ffffff80' }))).toThrow(TypeError);
  });
  it('3・4・6・8 桁の 16 進以外の色、不正な ID・サイズは拒否する', () => {
    for (const bad of ['red', '#12', '#12345', 'rgb(0,0,0)', '#gggggg']) expect(() => checkTextContrast(pair({ foreground: bad })), bad).toThrow(TypeError);
    expect(() => checkTextContrast(pair({ id: '' }))).toThrow(TypeError);
    expect(() => checkTextContrast(pair({ sizePx: 0 }))).toThrow(TypeError);
    expect(() => checkTextContrast(pair({ bold: 'yes' }))).toThrow(TypeError);
  });
});
