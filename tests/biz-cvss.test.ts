import { describe, expect, it } from 'vitest';
import { baseScore, parseVector, roundUp, score, severity } from '../scripts/catalog/biz-library/cvss';

const V = (s: string) => `CVSS:3.1/${s}`;
describe('cvss', () => {
  it('公開されている有名な脆弱性の基本評価値と一致する', () => {
    const cases: [string, number][] = [
      ['AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 9.8], // 典型的な RCE
      ['AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H', 10.0], // Log4Shell CVE-2021-44228
      ['AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 7.5], // Heartbleed CVE-2014-0160
      ['AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', 7.8], // ローカル権限昇格
      ['AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', 6.1], // 反射型 XSS
      ['AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N', 4.3],
      ['AV:P/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N', 1.6],
      ['AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', 7.5],
      ['AV:N/AC:L/PR:H/UI:N/S:C/C:H/I:H/A:H', 9.1],
      ['AV:A/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:L', 6.3], // 手計算: 3.3734 + 2.8353 = 6.2086 → 6.3
    ];
    for (const [v, expected] of cases) expect([v, score(V(v)).score]).toEqual([v, expected]);
  });
  it('影響が無ければ 0.0 (None)', () => {
    expect(score(V('AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N'))).toMatchObject({ score: 0, severity: 'none' });
    expect(score(V('AV:N/AC:L/PR:N/UI:N/S:C/C:N/I:N/A:N')).score).toBe(0);
  });
  it('severity の境目', () => {
    expect([0, 0.1, 3.9, 4, 6.9, 7, 8.9, 9, 10].map(severity)).toEqual(['none', 'low', 'low', 'medium', 'medium', 'high', 'high', 'critical', 'critical']);
    expect(() => severity(10.1)).toThrow(RangeError);
    expect(() => severity(-0.1)).toThrow(RangeError);
    expect(() => severity(NaN)).toThrow(RangeError);
  });
  it('Roundup: 3.1 は誤差を避ける。ちょうどの値は上げない', () => {
    expect(roundUp(4)).toBe(4);
    expect(roundUp(4.02)).toBe(4.1);
    expect(roundUp(4.000001)).toBe(4);       // 3.1 の仕様: 小数 5 桁で丸めてから判定
    expect(roundUp(9.9999999)).toBe(10);
    expect(roundUp(0)).toBe(0);
    // 3.0 は単純な切り上げなので、同じ入力でも 3.1 と値が違うことがある
    const m = parseVector('CVSS:3.0/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H');
    expect(m.version).toBe('3.0');
    expect(baseScore(m.metrics, '3.0')).toBe(9.8);
  });
  it('パース: 抜け・重複・未知の値・未知の指標・別の版は例外。前後の空白は許す', () => {
    expect(() => score(V('AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H'))).toThrow('missing metric: A');
    expect(() => score(V('AV:N/AV:L/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'))).toThrow('duplicate metric: AV');
    expect(() => score(V('AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'))).toThrow('invalid value for AV: X');
    expect(() => score(V('ZZ:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'))).toThrow('invalid metric');
    expect(() => score('AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toThrow('unsupported');
    expect(() => score('CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N')).toThrow('unsupported');
    expect(() => score('CVSS:2.0/AV:N')).toThrow('unsupported');
    expect(() => score(V('AV:N:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'))).toThrow('invalid metric');
    expect(score(`  ${V('AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')}  `).score).toBe(9.8);
    // 順序違いも受ける(仕様は固定順だが、現実のデータで崩れていることがある)
    expect(score(V('C:H/I:H/A:H/AV:N/AC:L/PR:N/UI:N/S:U')).score).toBe(9.8);
  });
});
