import { summarizeJUnitReports } from './junitSummary';

export function run(s: { reports: string[] }) {
  return summarizeJUnitReports(s.reports);
}
