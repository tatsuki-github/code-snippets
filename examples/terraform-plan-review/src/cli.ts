import { readFile } from 'node:fs/promises';
import { reviewTerraformPlan } from './lib/terraformPlanGate';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  return reviewTerraformPlan(input);
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exitCode = result.requiresReview ? 1 : 0;
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
