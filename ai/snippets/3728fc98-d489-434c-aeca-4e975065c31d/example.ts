import { continueSandboxDownload } from './sandboxArtifactRangeContinuity';

export function run(s: { progress: Parameters<typeof continueSandboxDownload>[0]; response: Parameters<typeof continueSandboxDownload>[1] }) {
  return continueSandboxDownload(s.progress, s.response);
}
