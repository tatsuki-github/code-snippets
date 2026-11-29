import { describe, expect, it } from 'vitest';
import { planLineRichMenuSwitch } from './lineRichMenuAlias';

const menu = (c: string) => 'richmenu-' + c.repeat(32);
const base = { aliasId: 'menu-main', desiredMenuId: menu('b') };

describe('lineRichMenuAlias', () => {
  it('別名がまだ無ければ、別名の作成（POST /alias）と切り替え action を返す', () => {
    expect(planLineRichMenuSwitch(base, 'page=2')).toEqual({
      action: { type: 'richmenuswitch', richMenuAliasId: 'menu-main', data: 'page=2' },
      write: { path: '/v2/bot/richmenu/alias', body: { richMenuAliasId: 'menu-main', richMenuId: menu('b') } },
    });
  });
  it('別名が別のメニューを指していれば、その別名の更新（POST /alias/{id}）', () => {
    expect(planLineRichMenuSwitch({ ...base, currentMenuId: menu('a') }, 'd').write).toEqual({ path: '/v2/bot/richmenu/alias/menu-main', body: { richMenuId: menu('b') } });
  });
  it('すでに目的のメニューなら API 呼び出しは不要（write は null）', () => {
    expect(planLineRichMenuSwitch({ ...base, currentMenuId: menu('b') }, 'd').write).toBeNull();
  });
  it('別名・メニュー ID の形式違いは拒否する', () => {
    expect(() => planLineRichMenuSwitch({ ...base, aliasId: 'Bad Alias' }, 'd')).toThrow(RangeError);
    expect(() => planLineRichMenuSwitch({ ...base, aliasId: 'a'.repeat(33) }, 'd')).toThrow(RangeError);
    expect(() => planLineRichMenuSwitch({ ...base, desiredMenuId: 'richmenu-123' }, 'd')).toThrow(RangeError);
    expect(() => planLineRichMenuSwitch({ ...base, currentMenuId: 'nope' }, 'd')).toThrow(RangeError);
  });
  it('action の data は 1〜300 文字', () => {
    expect(() => planLineRichMenuSwitch(base, '')).toThrow(RangeError);
    expect(() => planLineRichMenuSwitch(base, 'x'.repeat(301))).toThrow(RangeError);
    expect(planLineRichMenuSwitch(base, 'x'.repeat(300)).action.data).toHaveLength(300);
  });
});
