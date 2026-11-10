import { decodeCanIntelSignal } from './canIntelSignal';

export function run(s: { hex: string; signal: Parameters<typeof decodeCanIntelSignal>[1] }) {
  return decodeCanIntelSignal(s.hex, s.signal);
}
