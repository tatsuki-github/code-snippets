import { findSarifRegressions } from './sarifBaselineGate';

export function run(s: { report: Parameters<typeof findSarifRegressions>[0]; baseline: string[] }) {
  return findSarifRegressions(s.report, new Set(s.baseline));
}
