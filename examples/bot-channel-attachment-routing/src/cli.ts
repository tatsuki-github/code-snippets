import { readFile } from 'node:fs/promises';
import { routeBotAttachments } from './lib/botChannelAttachmentRouting';

export function run(s: { files: Parameters<typeof routeBotAttachments>[0]; channel: Parameters<typeof routeBotAttachments>[1] }) {
  return routeBotAttachments(s.files, s.channel);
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
