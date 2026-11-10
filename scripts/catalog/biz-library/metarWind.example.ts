import { parseMetarSurfaceWind } from './metarWind';

export function run(s: { reports: string[] }) {
  return s.reports.map(parseMetarSurfaceWind);
}
