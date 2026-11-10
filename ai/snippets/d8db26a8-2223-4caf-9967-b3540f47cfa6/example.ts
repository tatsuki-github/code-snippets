import { inspectEdifactDesadv } from './edifactDesadv';

export function run(s: { edi: string }) {
  return inspectEdifactDesadv(s.edi);
}
