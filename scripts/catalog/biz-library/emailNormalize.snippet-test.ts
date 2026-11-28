import { describe, expect, it } from 'vitest';
import { EmailError, canonicalEmail, isDisposable, parseEmail, uniqueKey } from './emailNormalize';

describe('emailNormalize', () => {
  it('Gmail: ドットと +タグを無視し、googlemail.com も同じ', () => {
    const k = 'taroyamada@gmail.com';
    for (const e of ['Taro.Yamada@Gmail.com', 'taro.yamada+news@gmail.com', 'TARO.YAMADA@googlemail.com', 't.a.r.o.y.a.m.a.d.a@gmail.com']) expect(uniqueKey(e)).toBe(k);
  });
  it('Gmail 以外ではドットは区別する。+タグは既定の対象ドメインだけ外す', () => {
    expect(uniqueKey('a.b@example.com')).toBe('a.b@example.com');
    expect(uniqueKey('a+x@example.com')).toBe('a+x@example.com');
    expect(uniqueKey('a+x@example.com', { stripPlusFor: 'all' })).toBe('a@example.com');
    expect(uniqueKey('a+x@outlook.com')).toBe('a@outlook.com');
    expect(uniqueKey('a+x@example.com', { stripPlusFor: ['example.com'] })).toBe('a@example.com');
  });
  it('+ だけのローカル部は空にしない', () => {
    expect(uniqueKey('+tag@gmail.com')).toBe('+tag@gmail.com');
  });
  it('全角・前後の空白・ドメインの大文字を直す。表示用はローカル部の綴りを残す', () => {
    expect(canonicalEmail(' Taro@Example.COM ')).toBe('Taro@example.com');
    expect(canonicalEmail('ｔａｒｏ＠ｅｘａｍｐｌｅ．ｃｏｍ')).toBe('taro@example.com');
  });
  it('日本語ドメイン（IDN）は punycode に', () => {
    expect(parseEmail('info@日本語.jp').domain).toBe('xn--wgv71a119e.jp');
  });
  it('形式の誤りは例外', () => {
    for (const bad of ['', 'a', '@x.com', 'a@', 'a@b', 'a@@b.com', 'a b@x.com', '.a@x.com', 'a.@x.com', 'a..b@x.com', 'a@-x.com', 'a@x..com', 'a@.com', 'a@x.com.', 'x'.repeat(65) + '@x.com', 'a@' + 'x'.repeat(64) + '.com', '日本@x.com']) {
      expect(() => parseEmail(bad), bad).toThrow(EmailError);
    }
  });
  it('使い捨てドメイン: サブドメインも対象、部分一致の別ドメインは対象外', () => {
    const list = ['tempmail.example', 'Mailinator.com'];
    expect(isDisposable('a@tempmail.example', list)).toBe(true);
    expect(isDisposable('a@x.y.tempmail.example', list)).toBe(true);
    expect(isDisposable('a@mailinator.com', list)).toBe(true);
    expect(isDisposable('a@nottempmail.example', list)).toBe(false);
    expect(isDisposable('a@example.com', list)).toBe(false);
  });
});
