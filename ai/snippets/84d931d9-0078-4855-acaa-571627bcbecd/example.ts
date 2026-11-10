import { isolateBuildCache } from './buildkitCacheTrustScope';

export function run(s: { builds: Parameters<typeof isolateBuildCache>[0][] }) {
  return s.builds.map(isolateBuildCache);
}
