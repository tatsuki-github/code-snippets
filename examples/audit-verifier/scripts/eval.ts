// 評価セットの実行と差分比較の CLI（FR-20）。
//   npx tsx scripts/eval.ts golden [fixtures/golden-set.json]     … 評価セットを実行し、検出率・誤検知を表示（不一致があれば終了コード 1）
//   npx tsx scripts/eval.ts run <input.json> [package.json]       … 1 件の入力を判定し、結果の JSON を標準出力へ
//   npx tsx scripts/eval.ts diff <a.json> <b.json>                … 2 つの結果の差分
import { readFileSync } from 'node:fs';
import { evaluateGolden, compareResults, type GoldenSet } from '../src/harness';
import { runKernel } from '../src/kernel/kernel';
import { loanExistence } from '../src/rules/loanExistence';
import { assertCaseInput } from '../src/schema';
import { hashOf } from '../src/lib/canonicalJson';

const [cmd, a, b] = process.argv.slice(2);
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
if (cmd === 'golden') {
  const r = evaluateGolden(read(a ?? 'fixtures/golden-set.json') as GoldenSet, loanExistence);
  for (const c of r.cases) console.log(`${c.ok ? 'OK ' : 'NG '} [${c.kind}] ${c.name}${c.problems.length ? '\n     ' + c.problems.join('\n     ') : ''}`);
  console.log(`\n不備の検出: ${r.defects.detected}/${r.defects.total}  正常ケースの誤検知: ${r.clean.falsePositives}/${r.clean.total}  期待との不一致: ${r.mismatches}`);
  process.exit(r.mismatches === 0 ? 0 : 1);
} else if (cmd === 'run' && a) {
  const pkg = b ? read(b) : loanExistence;
  const res = runKernel(assertCaseInput(read(a)), pkg);
  console.log(JSON.stringify({ resultHash: hashOf(res), ...res }, null, 2));
} else if (cmd === 'diff' && a && b) {
  const d = compareResults(read(a), read(b));
  console.log(d.identical ? '差分なし' : JSON.stringify(d.diffs, null, 2));
  process.exit(d.identical ? 0 : 1);
} else { console.error('usage: eval.ts golden [file] | run <input> [package] | diff <a> <b>'); process.exit(2); }
