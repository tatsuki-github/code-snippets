import { resumeWorkflowCheckpoint } from './workflowReplayCheckpoint';

export async function run(s: { steps: Parameters<typeof resumeWorkflowCheckpoint>[0]; saved: Parameters<typeof resumeWorkflowCheckpoint>[2]; artifacts: Record<string, string> }) {
  const verified = new Map<string, string>();
  for (const [id, content] of Object.entries(s.artifacts)) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
    const hex = [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    verified.set(id, 'sha256:' + hex);
  }
  return resumeWorkflowCheckpoint(s.steps, 'v1', s.saved, verified);
}
