import { readFile } from 'node:fs/promises';
import { previewWorkflowChanges } from './lib/workflowChangePreview';

export function run(s: { changes: Parameters<typeof previewWorkflowChanges>[0] }) {
  return previewWorkflowChanges(s.changes, 'sandbox', [{ connector: 'crm', resource: 'leads', actions: ['read', 'tag'] }]);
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
