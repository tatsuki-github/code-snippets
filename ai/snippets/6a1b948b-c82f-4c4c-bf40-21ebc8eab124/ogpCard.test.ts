import { describe, expect, it } from 'vitest';
import { displayWidth, ogpSvg, wrapText } from './ogpCard';

describe('ogpCard', () => {
  it('表示幅: 全角 2、半角 1、絵文字 2', () => {
    expect(displayWidth('abc')).toBe(3);
    expect(displayWidth('日本語')).toBe(6);
    expect(displayWidth('Aあ')).toBe(3);
    expect(displayWidth('ｱ')).toBe(1); // 半角カナは半角
    expect(displayWidth('Ａ')).toBe(2); // 全角英字
    expect(displayWidth('😀')).toBe(2);
  });
  it('折り返し: 幅 10 なら全角 5 文字ずつ', () => {
    expect(wrapText('あいうえおかきくけこさ', 10, 5)).toEqual(['あいうえお', 'かきくけこ', 'さ']);
  });
  it('禁則: 句読点・閉じ括弧が行頭に来ない（1 文字分はぶら下げる）', () => {
    expect(wrapText('あいうえお。かき', 10, 5)).toEqual(['あいうえお。', 'かき']);
    expect(wrapText('あいうえ「か」き', 10, 5)[1]).not.toMatch(/^」/);
  });
  it('行数の上限を超えたら最後の行を … で切り、幅を超えない', () => {
    const lines = wrapText('あ'.repeat(40), 10, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith('…')).toBe(true);
    expect(displayWidth(lines[1]!)).toBeLessThanOrEqual(10);
  });
  it('空白は 1 つにまとめ、前後を削る。空文字は []', () => {
    expect(wrapText('  a   b  ', 20, 3)).toEqual(['a b']);
    expect(wrapText('   ', 20, 3)).toEqual([]);
  });
  it('SVG: 寸法・タイトル・フッター。タグや引用符をエスケープする', () => {
    const svg = ogpSvg({ title: '<script>alert("x")</script> & より', site: 'S&S', author: '山田' });
    expect(svg).toContain('width="1200" height="630"');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('S&amp;S  ·  山田');
    expect(svg.startsWith('<svg') && svg.endsWith('</svg>')).toBe(true);
  });
  it('色は #hex か名前だけ。属性の注入を許さない', () => {
    const svg = ogpSvg({ title: 't', background: '"><script>', accent: 'red', foreground: '#fff' });
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('fill="#0f172a"'); // 不正な値は既定へ
    expect(svg).toContain('fill="red"');
    expect(ogpSvg({ title: 't', fontFamily: 'a"><x' })).not.toContain('<x');
  });
  it('長いタイトルは文字を小さくし、4 行までに収める。空のタイトルは例外', () => {
    const svg = ogpSvg({ title: 'あ'.repeat(300) });
    expect((svg.match(/<text /g) ?? []).length).toBeLessThanOrEqual(4);
    expect(svg).toContain('font-size="56"');
    expect(() => ogpSvg({ title: '  ' })).toThrow();
  });
});
