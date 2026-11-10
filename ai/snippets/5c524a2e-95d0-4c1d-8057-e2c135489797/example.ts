import { diffCycloneDxPackages } from './cycloneDxPurlDiff';

export function run(s: { old: Parameters<typeof diffCycloneDxPackages>[0]; next: Parameters<typeof diffCycloneDxPackages>[1] }) {
  return diffCycloneDxPackages(s.old, s.next);
}
