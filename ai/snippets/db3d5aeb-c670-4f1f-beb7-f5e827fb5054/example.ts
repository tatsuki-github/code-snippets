import { auditUnifiedDiff } from './unifiedDiffHunks';

export function run(s: { text: string }) {
  return auditUnifiedDiff(s.text);
}
