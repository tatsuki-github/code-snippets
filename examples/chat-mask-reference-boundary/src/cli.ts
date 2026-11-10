import { readFile } from 'node:fs/promises';
import { prepareChatMask, validateChatMaskReferences } from './lib/chatMaskReferences';

export function run(s: { text: string; response: string }) {
  const masked = prepareChatMask(s.text, 'FixtureA1');
  return { modelInput: masked.text, displayed: validateChatMaskReferences(s.response, masked.issued) };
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
