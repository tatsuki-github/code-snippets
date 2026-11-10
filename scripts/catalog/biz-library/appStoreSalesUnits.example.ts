import { sumAppStoreSalesUnits } from './appStoreSalesUnits';

export function run(s: { tsv: string }) {
  return sumAppStoreSalesUnits(s.tsv);
}
