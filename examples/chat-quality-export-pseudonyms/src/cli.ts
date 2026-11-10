import { readFile } from 'node:fs/promises';
import { pseudonymizeChatExport } from './lib/chatExportPseudonyms';

export async function run(s: { rows: Parameters<typeof pseudonymizeChatExport>[0] }) {
  const rows = await pseudonymizeChatExport(s.rows, 'a', 'fixture-export-key');
  return { sameParticipant: rows.length === 2 && rows[0].participant === rows[1].participant, text: rows.map((row) => row.text) };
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
