import { correlateGrokHookAudit } from './grokHookAuditCorrelation';

export function run(s: { records: Parameters<typeof correlateGrokHookAudit>[0]; events: Parameters<typeof correlateGrokHookAudit>[1] }) {
  return correlateGrokHookAudit(s.records, s.events);
}
