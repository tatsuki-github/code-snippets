import { describe, expect, it } from 'vitest';
import { runKernel, type CaseInput } from '../src/kernel/kernel';
import { hashOf } from '../src/lib/canonicalJson';
import { canonicalOrder } from '../src/normalize';
import { validateCaseInput } from '../src/schema';
import { loanExistence } from '../src/rules/loanExistence';
import { goodCase } from './fixtures';

/** NFR-02: 入力件数・チェック件数・処理時間・メモリを計測できる。目標値は NDA 後に確定する（ここでは参考値として計測し、極端な劣化だけを検出する）。 */
const big = (n: number): CaseInput => {
  const c = goodCase();
  const proto = c.items[0]!;
  c.items = Array.from({ length: n }, (_, i) => ({ ...structuredClone(proto), itemId: `L${String(i).padStart(5, '0')}`, bookBalance: 1_000_000, evidences: [
    { refId: `EV-${i}-a`, kind: 'bank_confirmation', balanceDate: '2030-03-31', statedBalance: 1_000_000, hash: 'sha256:aa' }, { refId: `EV-${i}-b`, kind: 'contract', hash: 'sha256:bb' }] as never }));
  c.case.glTotal = 1_000_000 * n;
  return c;
};
describe('規模', () => {
  it.each([1000, 5000])('借入先 %i 件 × 8 ルール', (n) => {
    const c = canonicalOrder(big(n));
    const t0 = performance.now();
    expect(validateCaseInput(c)).toEqual([]);
    const t1 = performance.now();
    const r = runKernel(c, loanExistence);
    const t2 = performance.now();
    const h = hashOf(r);
    const t3 = performance.now();
    expect(r.overall).toBe('Passed');
    expect(r.findings.length).toBe(n * 7 + 1);
    console.log(`[scale] items=${n} findings=${r.findings.length} validate=${(t1 - t0).toFixed(0)}ms kernel=${(t2 - t1).toFixed(0)}ms hash=${(t3 - t2).toFixed(0)}ms rss=${Math.round(process.memoryUsage().rss / 1e6)}MB resultBytes=${JSON.stringify(r).length} ${h.slice(0, 18)}`);
    expect(t2 - t1).toBeLessThan(15_000);
  });
});
