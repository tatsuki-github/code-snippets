import { planIntelHexSegments } from './intelHexSegments';

export function run(s: { text: string }) {
  return planIntelHexSegments(s.text);
}
