import { describe, expect, it } from 'vitest';
import { computeFocalCrop } from './focalCrop';

describe('focalCrop', () => {
  it('指定比率で最大の矩形を、焦点が中央になるよう切り出す', () => {
    expect(computeFocalCrop({ width: 1000, height: 500 }, { width: 1, height: 1 }, { x: 0.5, y: 0.5 })).toEqual({ x: 250, y: 0, width: 500, height: 500 });
  });
  it('焦点が端に寄っても、切り出しは画像の内側に収まる', () => {
    const img = { width: 1000, height: 500 };
    expect(computeFocalCrop(img, { width: 1, height: 1 }, { x: 0, y: 0.5 }).x).toBe(0);
    expect(computeFocalCrop(img, { width: 1, height: 1 }, { x: 1, y: 0.5 }).x).toBe(500);
    expect(computeFocalCrop(img, { width: 1, height: 1 }, { x: 0.2, y: 0.5 }).x).toBe(0);
  });
  it('縦長・横長の比率でも元画像を超えない（16:9 を正方形から）', () => {
    const r = computeFocalCrop({ width: 900, height: 900 }, { width: 16, height: 9 }, { x: 0.5, y: 0.5 });
    expect(r.width).toBe(900);
    expect(r.height).toBeCloseTo(506.25);
    expect(r.y).toBeCloseTo(196.875);
  });
  it('目標が画像と同じ比率なら画像全体', () => {
    expect(computeFocalCrop({ width: 800, height: 600 }, { width: 4, height: 3 }, { x: 0.3, y: 0.9 })).toEqual({ x: 0, y: 0, width: 800, height: 600 });
  });
  it('焦点が 0〜1 の外・寸法が正の有限数でなければ拒否する', () => {
    const ok = { width: 100, height: 100 };
    expect(() => computeFocalCrop(ok, ok, { x: 1.1, y: 0 })).toThrow(RangeError);
    expect(() => computeFocalCrop(ok, ok, { x: NaN, y: 0 })).toThrow(RangeError);
    expect(() => computeFocalCrop({ width: 0, height: 10 }, ok, { x: 0, y: 0 })).toThrow(RangeError);
    expect(() => computeFocalCrop(ok, { width: Infinity, height: 1 }, { x: 0, y: 0 })).toThrow(RangeError);
  });
});
