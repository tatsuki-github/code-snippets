import { cidrsOverlap } from './cidrOverlap';

export function run(s: { pairs: [string, string][] }) {
  return s.pairs.map(([left, right]) => cidrsOverlap(left, right));
}
