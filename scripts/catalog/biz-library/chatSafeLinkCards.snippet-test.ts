import { describe, expect, it } from 'vitest';
import { resolveChatLinkCards } from './chatSafeLinkCards';

const origins = new Set(['https://help.example.com']);
const catalog = [{ id: 'faq', label: 'よくある質問', href: 'https://help.example.com/faq' }, { id: 'contact', label: 'お問い合わせ', href: 'https://help.example.com/contact' }];

describe('chatSafeLinkCards', () => {
  it('モデルが選んだ ID を、あらかじめ登録された表示名とリンクに置き換える（モデルが URL を作らない）', () => {
    expect(resolveChatLinkCards(['contact', 'faq'], catalog, origins)).toEqual([{ label: 'お問い合わせ', href: 'https://help.example.com/contact' }, { label: 'よくある質問', href: 'https://help.example.com/faq' }]);
    expect(resolveChatLinkCards([], catalog, origins)).toEqual([]);
  });
  it('登録のない ID・重複した ID・6 件以上は拒否する', () => {
    expect(() => resolveChatLinkCards(['unknown'], catalog, origins)).toThrow('Unknown chat link ID');
    expect(() => resolveChatLinkCards(['faq', 'faq'], catalog, origins)).toThrow('Invalid chat link IDs');
    expect(() => resolveChatLinkCards(['a', 'b', 'c', 'd', 'e', 'f'], catalog, origins)).toThrow('Invalid chat link IDs');
  });
  it('カタログの不備（安全でない URL・許可されていない接続元・空の表示名・長すぎる表示名・ID の重複や形式違い）は拒否する', () => {
    const bad = (card: Record<string, string>) => () => resolveChatLinkCards([], [{ ...catalog[0]!, ...card }], origins);
    expect(bad({ href: 'http://help.example.com/faq' })).toThrow('Unsafe chat link card');
    expect(bad({ href: 'https://127.0.0.1/faq' })).toThrow('Unsafe chat link card');
    expect(bad({ href: 'https://evil.example.com/faq' })).toThrow('Unsafe chat link card');
    expect(bad({ label: ' ' })).toThrow('Unsafe chat link card');
    expect(bad({ label: 'x'.repeat(121) })).toThrow('Unsafe chat link card');
    expect(bad({ id: 'has space' })).toThrow('Unsafe chat link card');
    expect(() => resolveChatLinkCards([], [catalog[0]!, catalog[0]!], origins)).toThrow('Unsafe chat link card');
  });
});
