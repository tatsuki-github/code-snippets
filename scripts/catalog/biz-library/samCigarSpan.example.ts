import { calculateSamCigarSpan } from './samCigarSpan';

export function run(s: { pos: number; cigar: string }) {
  return calculateSamCigarSpan(s.pos, s.cigar);
}
