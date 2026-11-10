import { compareDnsSerial } from './dnsSerialArithmetic';

export function run(s: { pairs: [number, number][] }) {
  return s.pairs.map(([candidate, current]) => compareDnsSerial(candidate, current));
}
