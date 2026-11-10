import { inspectWavPcm } from './wavPcmLayout';
import { bytesFromHex } from './protocolBytes';

export function run(s: { hex: string }) {
  return inspectWavPcm(bytesFromHex(s.hex));
}
