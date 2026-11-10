import { readFile } from 'node:fs/promises';
import { planWhatsAppAiReply } from './lib/whatsappAiReplyWindow';

export function run(s: { chat: Parameters<typeof planWhatsAppAiReply>[0]; now: number }) {
  return planWhatsAppAiReply(s.chat, s.now);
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
