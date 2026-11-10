import { validateSandboxArtifact } from './sandboxOutputContentVerification';

export async function run(s: { declared: Parameters<typeof validateSandboxArtifact>[0]; job: string; text: string }) {
  return validateSandboxArtifact(s.declared, { job: s.job, key: s.declared.key, mime: 'text/plain',
    bytes: new TextEncoder().encode(s.text) }, 1024);
}
