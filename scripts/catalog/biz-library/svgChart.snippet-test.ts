import { describe, expect, it } from 'vitest';
import { barChart, ChartError, lineChart, niceTicks, pieChart, svgDataUri } from './svgChart';

const rects = (svg: string) => [...svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)" fill="(#[0-9A-F]{6})"><title>([^<]*)<\/title>/g)].map((m) => ({ x: +m[1]!, y: +m[2]!, w: +m[3]!, h: +m[4]!, fill: m[5]!, title: m[6]! }));

describe('svgChart', () => {
  it('niceTicks: 切りのよい刻みで範囲を覆う', () => {
    expect(niceTicks(0, 100)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(0, 151000)).toEqual([0, 50000, 100000, 150000, 200000]);
    expect(niceTicks(-30, 70)).toEqual([-40, -20, 0, 20, 40, 60, 80]);
    expect(niceTicks(0, 0.3)).toEqual([0, 0.1, 0.2, 0.3]);
    expect(niceTicks(0, 0)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(niceTicks(5, 5)[0]).toBe(0);
    expect(() => niceTicks(1, 0)).toThrow(ChartError);
    expect(() => niceTicks(0, Infinity)).toThrow(ChartError);
  });

  it('棒グラフ: 高さが値に比例し、負の値は 0 の線から下へ伸びる', () => {
    const svg = barChart({ categories: ['a', 'b', 'c'], series: [{ name: 's', values: [50, 100, -50] }] });
    const [a, b, c] = rects(svg);
    expect(b!.h / a!.h).toBeCloseTo(2, 1);
    expect(a!.y + a!.h).toBeCloseTo(b!.y + b!.h, 1); // どちらも 0 の線に接する
    expect(c!.y).toBeCloseTo(a!.y + a!.h, 1); // 負の棒は 0 の線から始まる
    expect(c!.h).toBeCloseTo(a!.h, 1);
  });

  it('積み上げ: 棒が重ならずに積まれる。0 と null は描かない', () => {
    const svg = barChart({ categories: ['a', 'b'], series: [{ name: 'x', values: [10, 0] }, { name: 'y', values: [30, null] }], stacked: true });
    const bars = rects(svg);
    expect(bars).toHaveLength(2);
    expect(bars[1]!.y + bars[1]!.h).toBeCloseTo(bars[0]!.y, 1);
    expect(bars[1]!.h / bars[0]!.h).toBeCloseTo(3, 1);
    expect(bars[0]!.fill).not.toBe(bars[1]!.fill);
    expect(() => barChart({ categories: ['a'], series: [{ name: 'x', values: [-1] }], stacked: true })).toThrow(ChartError);
  });

  it('折れ線: 欠損で線を切り、点は値のある所だけ', () => {
    const svg = lineChart({ categories: ['1', '2', '3', '4'], series: [{ name: 's', values: [1, 2, null, 4] }] });
    const d = /<path d="([^"]+)"/.exec(svg)![1]!;
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d.match(/L/g)).toHaveLength(1);
    expect(svg.match(/<circle /g)).toHaveLength(3);
    expect(() => lineChart({ categories: ['1'], series: [{ name: 's', values: [null] }] })).toThrow(ChartError);
  });

  it('円グラフ: 割合の表示、1 項目だけなら円、0 の項目は扇形を描かない', () => {
    const svg = pieChart({ slices: [{ label: 'A', value: 3 }, { label: 'B', value: 1 }, { label: 'C', value: 0 }], donut: true });
    expect(svg.match(/<path /g)).toHaveLength(2);
    expect(svg).toContain('A: 3（75%）');
    expect(svg).toContain('C: 0（0%）');
    expect(/A[\d.]+ [\d.]+ 0 1 1/.test(svg)).toBe(true); // 75% は大きい弧
    expect(pieChart({ slices: [{ label: 'only', value: 5 }] })).not.toContain('<path ');
    for (const slices of [[], [{ label: 'x', value: 0 }], [{ label: 'x', value: -1 }], [{ label: 'x', value: NaN }]]) expect(() => pieChart({ slices })).toThrow(ChartError);
  });

  it('ラベルをエスケープし、読み上げ用の説明を付ける', () => {
    const svg = barChart({ title: '<script>alert(1)</script>', categories: ['"a"&b'], series: [{ name: "x' onload='y", values: [1] }, { name: 'z', values: [2] }] });
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(svg).toContain('&quot;a&quot;&amp;b');
    expect(svg).not.toContain("x' onload");
    expect(svg).toContain('role="img"');
    expect(/<desc>[^<]*z: [^<]*2<\/desc>/.test(svg)).toBe(true);
    expect(svg.match(/<svg /g)).toHaveLength(1);
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
  });

  it('不正な入力は例外にする。同じ入力からは同じ出力', () => {
    const base = { categories: ['a', 'b'], series: [{ name: 's', values: [1, 2] }] };
    expect(() => barChart({ ...base, series: [{ name: 's', values: [1] }] })).toThrow(/一致しません/);
    expect(() => barChart({ ...base, series: [{ name: 's', values: [1, NaN] }] })).toThrow(ChartError);
    expect(() => barChart({ ...base, categories: [], series: [{ name: 's', values: [] }] })).toThrow(ChartError);
    expect(() => barChart({ ...base, series: [] })).toThrow(ChartError);
    expect(() => barChart({ ...base, width: 10 })).toThrow(ChartError);
    expect(() => barChart({ ...base, colors: ['red" onload="x'] })).toThrow(ChartError);
    expect(barChart(base)).toBe(barChart(base));
    expect(svgDataUri(barChart(base)).startsWith('data:image/svg+xml;charset=utf-8,%3Csvg')).toBe(true);
  });
});
