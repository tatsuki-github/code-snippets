import { describe, expect, it } from 'vitest';
import { planIiifImageCrop } from './iiifImageCrop';

const service = 'https://iiif.example.org/image/abc';
const image = { width: 1000, height: 800 };

describe('iiifImageCrop', () => {
  it('画像の内側に収まる範囲は IIIF Image API の URL にする', () => {
    const r = planIiifImageCrop(service, image, { x: 100, y: 200, width: 300, height: 300 }, 1000);
    expect(r.url).toBe('https://iiif.example.org/image/abc/100,200,300,300/300,/0/default.jpg');
    expect(r.outputWidth).toBe(300);
  });
  it('画像の外にはみ出した分は切り詰め、出力幅は上限で抑える', () => {
    const r = planIiifImageCrop(service, image, { x: -50, y: 100, width: 300, height: 300 }, 200);
    expect(r.region).toEqual({ x: 0, y: 100, width: 250, height: 300 });
    expect(r.url).toBe('https://iiif.example.org/image/abc/0,100,250,300/200,/0/default.jpg');
    expect(planIiifImageCrop(service, image, { x: 900, y: 700, width: 500, height: 500 }, 5000).region).toEqual({ x: 900, y: 700, width: 100, height: 100 });
  });
  it('サービス URL の末尾のスラッシュは重ねない', () => {
    expect(planIiifImageCrop(service + '//', image, { x: 0, y: 0, width: 10, height: 10 }, 10).url).toContain('/image/abc/0,0,10,10/');
  });
  it('範囲が画像の完全に外なら拒否する', () => {
    expect(() => planIiifImageCrop(service, image, { x: 2000, y: 0, width: 10, height: 10 }, 10)).toThrow('outside');
    expect(() => planIiifImageCrop(service, image, { x: -100, y: 0, width: 50, height: 10 }, 10)).toThrow('outside');
  });
  it('https 以外・資格情報・クエリやフラグメント入りのサービス URL、不正な寸法は拒否する', () => {
    const r = { x: 0, y: 0, width: 10, height: 10 };
    expect(() => planIiifImageCrop('http://iiif.example.org/i', image, r, 10)).toThrow('Invalid IIIF service URL');
    expect(() => planIiifImageCrop('https://u:p@iiif.example.org/i', image, r, 10)).toThrow('Invalid IIIF service URL');
    expect(() => planIiifImageCrop(service + '?x=1', image, r, 10)).toThrow('Invalid IIIF service URL');
    expect(() => planIiifImageCrop(service, image, { ...r, width: 0 }, 10)).toThrow(RangeError);
    expect(() => planIiifImageCrop(service, image, { ...r, x: 1.5 }, 10)).toThrow(RangeError);
    expect(() => planIiifImageCrop(service, image, r, 0)).toThrow(RangeError);
  });
});
