import { dropFrameIndex } from './smpteDropframe';

export function run(s: { nominal: 30 | 60; labels: string[] }) {
  return s.labels.map((label) => dropFrameIndex(label, s.nominal));
}
