import { readFile } from 'node:fs/promises';
import { admitWorkflowApprovalForm } from './lib/workflowApprovalForm';

export function run(s: { form: Parameters<typeof admitWorkflowApprovalForm>[0]; submitted: Parameters<typeof admitWorkflowApprovalForm>[1] }) {
  return admitWorkflowApprovalForm(s.form, s.submitted);
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
