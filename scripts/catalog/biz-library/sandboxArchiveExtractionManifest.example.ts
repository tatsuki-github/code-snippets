import { planSandboxArchive } from './sandboxArchiveExtractionManifest';

export function run(s: { entries: Parameters<typeof planSandboxArchive>[0]; budget: Parameters<typeof planSandboxArchive>[1] }) {
  return planSandboxArchive(s.entries, s.budget);
}
