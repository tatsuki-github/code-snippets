import { describe, expect, it } from 'vitest';
import { committedPrefix, stabilizeMarkdown } from './streamingMarkdown';

const s = (t: string) => stabilizeMarkdown(t);

describe('stabilizeMarkdown', () => {
  it('閉じていない強調・取り消し線・インラインコードを閉じる', () => {
    expect(s('これは **重要')).toBe('これは **重要**');
    expect(s('*斜体と **太字')).toBe('*斜体と **太字***');
    expect(s('~~取り消')).toBe('~~取り消~~');
    expect(s('`npm ru')).toBe('`npm ru`');
    expect(s('`a*b` と **x')).toBe('`a*b` と **x**'); // コードの中の * は数えない
    expect(s('snake_case_name の __強')).toBe('snake_case_name の __強__');
    expect(s('* 項目 1\n* 項目 *2')).toBe('* 項目 1\n* 項目 *2*'); // 行頭のリスト記号は数えない
    expect(s('**完了**した')).toBe('**完了**した');
  });
  it('前の段落は確定として触らず、最後の段落だけ閉じる', () => {
    expect(s('*a* 確定\n\n**途中')).toBe('*a* 確定\n\n**途中**');
  });
  it('閉じていないコードフェンスを閉じ、中身は手を加えない', () => {
    expect(s('説明\n```js\nconst a = "**";')).toBe('説明\n```js\nconst a = "**";\n```');
    expect(s('~~~\nx\n')).toBe('~~~\nx\n~~~');
    expect(s('```\na\n```\n\n**b')).toBe('```\na\n```\n\n**b**');
    expect(s('````md\n```\ninner\n```\n')).toBe('````md\n```\ninner\n```\n````'); // 長いフェンスの中の短いフェンス
  });
  it('書きかけのリンク・画像・自動リンクは文字だけにする', () => {
    expect(s('詳しくは[マニュアル](https://exa')).toBe('詳しくはマニュアル');
    expect(s('図: ![構成図](https://x/a.pn')).toBe('図: ');
    expect(s('[完成](https://x.jp) と [途中](h')).toBe('[完成](https://x.jp) と 途中');
    expect(s('<https://example.com/pa')).toBe('https://example.com/pa');
  });
  it('表は区切り行が届くまで保留し、記号だけの行も保留する', () => {
    expect(s('結果:\n\n| 名前 | 点数 |')).toBe('結果:\n');
    expect(s('結果:\n\n| 名前 | 点数 |\n|--')).toBe('結果:\n');
    expect(s('| 名前 | 点数 |\n| --- | --- |')).toBe('| 名前 | 点数 |\n| --- | --- |');
    expect(s('| 名前 | 点数 |\n| --- | --- |\n| 山田 | 9')).toBe('| 名前 | 点数 |\n| --- | --- |\n| 山田 | 9');
    expect(s('本文\n\n##')).toBe('本文\n');
    expect(s('リスト:\n- a\n- ')).toBe('リスト:\n- a');
  });
  it('完成した文字列はそのまま。どの位置で切っても例外にならない', () => {
    const full = '# 見出し\n\n本文の **太字** と `code`、[リンク](https://x.jp)。\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n```ts\nconst x = 1;\n```\n';
    expect(stabilizeMarkdown(full, { done: true })).toBe(full);
    for (let i = 0; i <= full.length; i++) expect(() => s(full.slice(0, i))).not.toThrow();
    expect(s(full)).toBe(full);
  });
});

describe('committedPrefix', () => {
  it('最後の段落の区切りまで（コードの途中ならコードの前まで）', () => {
    expect(committedPrefix('a\n\nb\n\nc')).toBe('a\n\nb\n\n');
    expect(committedPrefix('a\n\n```\ncode\n\nmore')).toBe('a\n\n');
    expect(committedPrefix('one line')).toBe('');
  });
});
