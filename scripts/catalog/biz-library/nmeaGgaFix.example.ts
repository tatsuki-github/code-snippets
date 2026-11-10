import { decodeNmeaGga } from './nmeaGgaFix';

export function run(s: { sentences: string[] }) {
  return s.sentences.map(decodeNmeaGga);
}
