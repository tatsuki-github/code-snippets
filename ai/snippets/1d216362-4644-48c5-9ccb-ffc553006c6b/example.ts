import { decideContainerStop } from './dockerJobDeadlineSignal';

export function run(s: { items: Parameters<typeof decideContainerStop>[] }) {
  return s.items.map((item) => decideContainerStop(...item));
}
