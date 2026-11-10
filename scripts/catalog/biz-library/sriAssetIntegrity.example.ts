import { verifySriAsset } from './sriAssetIntegrity';

export function run(s: { text: string; metadata: string[] }) {
  return Promise.all(s.metadata.map((item) => verifySriAsset(new TextEncoder().encode(s.text), item)));
}
