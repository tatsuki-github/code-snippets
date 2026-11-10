import { indexMp4Boxes } from './mp4BoxIndex';
import { bytesFromHex } from './protocolBytes';

export function run(s: { hex: string }) {
  return indexMp4Boxes(bytesFromHex(s.hex));
}
