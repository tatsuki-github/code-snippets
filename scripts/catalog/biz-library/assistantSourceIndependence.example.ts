import { checkIndependentReports } from './assistantSourceIndependence';

export function run(s: { reports: Parameters<typeof checkIndependentReports>[0]; publishers: Parameters<typeof checkIndependentReports>[1]; quorum: number }) {
  return checkIndependentReports(s.reports, s.publishers, s.quorum);
}
