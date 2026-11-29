import { describe, expect, it } from 'vitest';
import { formatPrometheusText } from './prometheusText';

describe('prometheusText', () => {
  it('HELP・TYPE の行とサンプルをテキスト形式にする。ラベルは名前順', () => {
    expect(formatPrometheusText([{ name: 'jobs_total', type: 'counter', help: 'Total jobs', samples: [{ value: 3, labels: { status: 'ok', app: 'x' } }] }]))
      .toBe('# HELP jobs_total Total jobs\n# TYPE jobs_total counter\njobs_total{app="x",status="ok"} 3\n');
  });
  it('ラベルなし・HELP なしでもよく、小数や負のゲージも出せる。0 件なら空文字', () => {
    expect(formatPrometheusText([{ name: 'temp', type: 'gauge', samples: [{ value: -1.5 }, { value: 0.25, labels: { room: 'a' } }] }])).toBe('# TYPE temp gauge\ntemp -1.5\ntemp{room="a"} 0.25\n');
    expect(formatPrometheusText([])).toBe('');
  });
  it('ラベル値の " \\ 改行と、HELP の \\ 改行をエスケープする', () => {
    const text = formatPrometheusText([{ name: 'm', type: 'gauge', help: 'a\nb\\c', samples: [{ value: 1, labels: { k: 'q"u\\o\nte' } }] }]);
    expect(text).toContain('# HELP m a\\nb\\\\c\n');
    expect(text).toContain('m{k="q\\"u\\\\o\\nte"} 1');
  });
  it('制御文字を含む文字列は拒否する', () => {
    expect(() => formatPrometheusText([{ name: 'm', type: 'gauge', samples: [{ value: 1, labels: { k: 'a\u0001' } }] }])).toThrow(TypeError);
  });
  it('不正・重複した名前、未知の型は拒否する', () => {
    const fam = { name: 'm', type: 'gauge' as const, samples: [] };
    expect(() => formatPrometheusText([{ ...fam, name: '1bad' }])).toThrow(TypeError);
    expect(() => formatPrometheusText([{ ...fam, name: 'a-b' }])).toThrow(TypeError);
    expect(() => formatPrometheusText([fam, fam])).toThrow(TypeError);
    expect(() => formatPrometheusText([{ ...fam, type: 'histogram' as never }])).toThrow(TypeError);
  });
  it('カウンターの負数・非有限の値は拒否する（ゲージの負数は可）', () => {
    expect(() => formatPrometheusText([{ name: 'c', type: 'counter', samples: [{ value: -1 }] }])).toThrow(TypeError);
    expect(() => formatPrometheusText([{ name: 'g', type: 'gauge', samples: [{ value: NaN }] }])).toThrow(TypeError);
    expect(() => formatPrometheusText([{ name: 'g', type: 'gauge', samples: [{ value: Infinity }] }])).toThrow(TypeError);
  });
  it('ラベル名の誤り（予約の __ 始まり・ハイフン）と、同じラベルの組の重複は拒否する', () => {
    expect(() => formatPrometheusText([{ name: 'g', type: 'gauge', samples: [{ value: 1, labels: { __x: 'a' } }] }])).toThrow(TypeError);
    expect(() => formatPrometheusText([{ name: 'g', type: 'gauge', samples: [{ value: 1, labels: { 'a-b': 'a' } }] }])).toThrow(TypeError);
    expect(() => formatPrometheusText([{ name: 'g', type: 'gauge', samples: [{ value: 1, labels: { a: '1', b: '2' } }, { value: 2, labels: { b: '2', a: '1' } }] }])).toThrow('Duplicate');
  });
});
