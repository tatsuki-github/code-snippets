import { expandDashTimeline, type SegmentTime } from './dashSegmentTimeline';

export function run(s: { entries: SegmentTime[]; end?: number }) {
  return expandDashTimeline(s.entries, s.end);
}
