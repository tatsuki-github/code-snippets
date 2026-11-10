import { measureBedCoverage, type BedRegion } from './bedIntervalCoverage';

export function run(s: { bed: string; region: BedRegion }) {
  return measureBedCoverage(s.bed, s.region);
}
