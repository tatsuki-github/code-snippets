import { readFile } from 'node:fs/promises';
import { triageAiDocumentFields } from './lib/docAiFieldReview';

export function run(s: { rules: Parameters<typeof triageAiDocumentFields>[0]; ocr: Parameters<typeof triageAiDocumentFields>[1]; text: Parameters<typeof triageAiDocumentFields>[2] }) {
  return triageAiDocumentFields(s.rules, s.ocr, s.text);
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
