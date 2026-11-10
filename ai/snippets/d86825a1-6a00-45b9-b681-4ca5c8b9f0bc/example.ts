import { previewWorkflowChanges } from './workflowChangePreview';

export function run(s: { changes: Parameters<typeof previewWorkflowChanges>[0] }) {
  return previewWorkflowChanges(s.changes, 'sandbox', [{ connector: 'crm', resource: 'leads', actions: ['read', 'tag'] }]);
}
