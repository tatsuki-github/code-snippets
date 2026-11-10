import { chooseOciManifest } from './ociPlatformManifestPinning';

export function run(s: { index: Parameters<typeof chooseOciManifest>[0]; platform: Parameters<typeof chooseOciManifest>[1] }) {
  return chooseOciManifest(s.index, s.platform);
}
