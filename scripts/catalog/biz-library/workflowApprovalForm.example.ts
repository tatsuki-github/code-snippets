import { admitWorkflowApprovalForm } from './workflowApprovalForm';

export function run(s: { form: Parameters<typeof admitWorkflowApprovalForm>[0]; submitted: Parameters<typeof admitWorkflowApprovalForm>[1] }) {
  return admitWorkflowApprovalForm(s.form, s.submitted);
}
