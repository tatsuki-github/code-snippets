import { verifyPortRoute } from './unlocodePortRouting';

export function run(s: { csv: string; route: string[]; statuses: string[] }) {
  return verifyPortRoute(s.csv, s.route, new Set(s.statuses));
}
