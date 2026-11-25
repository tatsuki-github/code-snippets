// CI で: npx vitest run --coverage --coverage.reporter=lcov のあと
//   git diff -U0 origin/main...HEAD > changes.diff
//   npx tsx scripts/diff-coverage.ts coverage/lcov.info changes.diff
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { diffCoverage, formatReport, parseDiff, parseLcov } from './diffCoverage';

const lcov = parseLcov(readFileSync(process.argv[2] ?? 'coverage/lcov.info', 'utf8'));
const diff = process.argv[3]
  ? readFileSync(process.argv[3], 'utf8')
  : execFileSync('git', ['diff', '-U0', 'origin/main...HEAD'], {
      encoding: 'utf8',
    });

const report = diffCoverage(lcov, parseDiff(diff), {
  threshold: 80,
  include: /^src\//,
  exclude: /\.(test|spec)\.[jt]sx?$/,
});
console.log(formatReport(report)); // GitHub Actions なら >> $GITHUB_STEP_SUMMARY へ
if (!report.pass) process.exit(1);
