import { describe, expect, it } from 'vitest';
import { cidrsOverlap } from './cidrOverlap';

describe('cidrsOverlap', () => {
  it('IPv4: 含む関係・同じ範囲は重なる。隣り合うだけ・離れた範囲は重ならない', () => {
    expect(cidrsOverlap('10.0.0.0/8', '10.1.2.0/24')).toBe(true);
    expect(cidrsOverlap('10.1.2.0/24', '10.0.0.0/8')).toBe(true); // 順序に依らない
    expect(cidrsOverlap('192.168.1.0/24', '192.168.1.0/24')).toBe(true);
    expect(cidrsOverlap('192.168.0.0/24', '192.168.1.0/24')).toBe(false); // 隣接
    expect(cidrsOverlap('10.0.0.0/8', '11.0.0.0/8')).toBe(false);
  });
  it('ホスト部のビットが立っていても、ネットワークとして扱う（10.1.2.3/8 は 10.0.0.0/8）', () => {
    expect(cidrsOverlap('10.1.2.3/8', '10.200.0.0/16')).toBe(true);
    expect(cidrsOverlap('192.168.1.77/24', '192.168.1.0/24')).toBe(true);
  });
  it('端: /0 は全体、/32 は 1 アドレス', () => {
    expect(cidrsOverlap('0.0.0.0/0', '203.0.113.5/32')).toBe(true);
    expect(cidrsOverlap('203.0.113.5/32', '203.0.113.5/32')).toBe(true);
    expect(cidrsOverlap('203.0.113.5/32', '203.0.113.6/32')).toBe(false);
    expect(cidrsOverlap('255.255.255.255/32', '255.255.255.254/31')).toBe(true);
  });
  it('IPv6: 省略表記（::）・含む関係・重ならない範囲', () => {
    expect(cidrsOverlap('2001:db8::/32', '2001:db8:1::/48')).toBe(true);
    expect(cidrsOverlap('2001:db8::/32', '2001:db9::/32')).toBe(false);
    expect(cidrsOverlap('::/0', 'fe80::1/128')).toBe(true);
    expect(cidrsOverlap('2001:0db8:0000:0000:0000:0000:0000:0001/128', '2001:db8::1/128')).toBe(true);
    expect(cidrsOverlap('::1/128', '::2/128')).toBe(false);
  });
  it('IPv4 と IPv6 は混ざらない（重ならない）', () => {
    expect(cidrsOverlap('0.0.0.0/0', '::/0')).toBe(false);
  });
  it('不正な入力は SyntaxError', () => {
    for (const bad of ['10.0.0.0', '10.0.0.0/33', '10.0.0.0/-1', '10.0.0/24', '256.0.0.0/8', '10.0.0.0/08', '10.0.0.0/8/8', 'abc/8', '10.0.0.0/', '2001:db8::/129', 'gggg::/32', '010.0.0.0/8', '::1::2/64'])
      expect(() => cidrsOverlap(bad, '10.0.0.0/8'), bad).toThrow(SyntaxError);
  });
});
