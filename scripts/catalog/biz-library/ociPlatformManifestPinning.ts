type Platform = { os: string; architecture: string; variant?: string };
type Descriptor = { digest: string; mediaType: string; platform?: Platform };
const imageTypes = ['application/vnd.oci.image.manifest.v1+json', 'application/vnd.docker.distribution.manifest.v2+json'];

export function chooseOciManifest(index: { manifests: Descriptor[] }, platform: Platform) {
  if (!platform.os || !platform.architecture || !Array.isArray(index.manifests)) throw new TypeError('Invalid OCI platform request');
  const matches = index.manifests.filter((entry) => imageTypes.includes(entry.mediaType) &&
    entry.platform?.os === platform.os && entry.platform.architecture === platform.architecture &&
    (entry.platform.variant ?? '') === (platform.variant ?? ''));
  if (matches.length !== 1 || !/^sha256:[a-f0-9]{64}$/.test(matches[0].digest)) {
    throw new Error('No unique OCI platform manifest');
  }
  return matches[0].digest;
}
