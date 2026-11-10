import { fuseRagRankings } from './ragRankFusion';

export function run(s: { lists: Parameters<typeof fuseRagRankings>[0]; limit: number }) {
  return fuseRagRankings(s.lists, s.limit).map(({ id }) => id);
}
