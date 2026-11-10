import { readFile } from 'node:fs/promises';
import { parseMailchimpAudienceChange } from './lib/mailchimpAudienceWebhook';

export function run(s: { body: string; listId: string }) {
  let duplicateRejected = false;
  try {
    parseMailchimpAudienceChange(s.body + '&type=subscribe', s.listId);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    duplicateRejected = true;
  }
  return {
    event: parseMailchimpAudienceChange(s.body, s.listId),
    unknownList: parseMailchimpAudienceChange(s.body, 'other'),
    duplicateRejected,
  };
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
