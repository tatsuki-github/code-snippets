import { selectRagVisibleRevisions } from './ragRevisionAcl';

export function run(s: { rows: Parameters<typeof selectRagVisibleRevisions>[0]; groups: string[] }) {
  return selectRagVisibleRevisions(s.rows, { tenant: 'a', groups: new Set(s.groups), now: 10 });
}
