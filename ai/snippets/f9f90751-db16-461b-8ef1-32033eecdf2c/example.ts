import { applyWorkflowHumanCorrection } from './workflowHumanCorrection';

export function run(s: { draft: Parameters<typeof applyWorkflowHumanCorrection>[0]; revision: number; patch: Record<string, string | null> }) {
  return applyWorkflowHumanCorrection(s.draft, s.revision, s.patch, new Set(['company', 'note']));
}
