import { describe, expect, it } from 'vitest';
import { contains, isJson, mapLimit, matches, maxLength, notContains, runEval } from './llmEval';

describe('llmEval', () => {
  it('チェック関数: 含む（大文字小文字は既定で無視）・含まない・正規表現・文字数', () => {
    expect(contains('Hello')('say hello')).toBeNull();
    expect(contains('Hello', false)('say hello')).toContain('含む必要');
    expect(notContains('NG')('this is NG')).toContain('含んではいけません');
    expect(notContains('NG')('fine')).toBeNull();
    expect(matches(/\d{3}/)('a123')).toBeNull();
    expect(matches(/\d{3}/)('ab')).toContain('一致する必要');
    expect(maxLength(3)('あいう')).toBeNull();
    expect(maxLength(3)('あいうえ')).toContain('（4）');
  });
  it('正規表現の g フラグがあっても、繰り返し使って結果が変わらない', () => {
    const check = matches(/ok/g);
    expect([check('ok'), check('ok'), check('ok')]).toEqual([null, null, null]);
  });
  it('JSON のチェック: 解析できるか、さらに中身の検証関数', () => {
    expect(isJson()('{"a":1}')).toBeNull();
    expect(isJson()('not json')).toBe('JSON として解析できません');
    const needsA = isJson((v) => ((v as { a?: number }).a === 1 ? null : 'a が 1 ではありません'));
    expect(needsA('{"a":1}')).toBeNull();
    expect(needsA('{"a":2}')).toBe('a が 1 ではありません');
  });
  it('評価の実行: すべてのチェックに通ればその件は合格。失敗理由を集め、合格率を出す', async () => {
    const s = await runEval(
      [{ name: 'ok', input: 'x', checks: [contains('ECHO')] }, { name: 'ng', input: 'y', checks: [contains('zzz'), maxLength(2)] }],
      async (i) => 'echo ' + i,
    );
    expect(s.total).toBe(2);
    expect(s.passed).toBe(1);
    expect(s.passRate).toBe(0.5);
    expect(s.results[0]).toMatchObject({ name: 'ok', passed: true, failures: [] });
    expect(s.results[1]!.failures).toHaveLength(2);
  });
  it('実行時の例外は、その件を失敗にして理由を残し、全体は止めない', async () => {
    const s = await runEval(
      [{ name: 'boom', input: 'a', checks: [] }, { name: 'fine', input: 'b', checks: [] }],
      async (i) => { if (i === 'a') throw new Error('API down'); return 'ok'; },
    );
    expect(s.results[0]).toMatchObject({ passed: false, failures: ['実行エラー'], error: 'API down' });
    expect(s.results[1]!.passed).toBe(true);
  });
  it('ケースが 0 件なら合格率 1。入力の順に結果を返す', async () => {
    expect((await runEval([], async () => '')).passRate).toBe(1);
    const s = await runEval([1, 2, 3].map((n) => ({ name: 'c' + n, input: String(n), checks: [] })), async (i) => i);
    expect(s.results.map((r) => r.name)).toEqual(['c1', 'c2', 'c3']);
  });
  it('並列数を制限して実行し、順序は保つ', async () => {
    let running = 0, peak = 0;
    const out = await mapLimit([5, 1, 3, 2], 2, async (n) => {
      running++; peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, n * 3));
      running--;
      return n * 10;
    });
    expect(out).toEqual([50, 10, 30, 20]);
    expect(peak).toBe(2);
    await expect(mapLimit([1], 0, async (n) => n)).rejects.toThrow(RangeError);
  });
});
